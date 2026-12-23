---
course: implied
module: implied-volatility
title: 1 · From a price to a volatility
summary: What a chain of options says before anybody believes a model, and the unit in which the rest is told.
---

=== read | implied-volatility-parity | Two prices and three missing dollars
skills: implied.parity-forward
minutes: 10
level: advanced
figure: implied/line

SYB202 is a company in an invented market. A share costs 100 dollars and pays no dividend. Interest is 4 % a year. Here are two options on it, both with three months to live.

| | Price |
|---|---|
| Call: the right to buy the share at 100 | 5.74 |
| Put: the right to sell the share at 100 | 7.70 |

Forget every theory of how shares move. Buy the call and sell the put. In three months the share is yours for 100 dollars, whatever happens. If it stands higher, you use your right. If it stands lower, the other side uses theirs. So the pair is the share itself, paid for in three months instead of today. Paying later saves a dollar of interest. The call should cost a dollar more than the put. It costs 1.96 less. There are 2.96 dollars lying in the street. Why does nobody pick them up?

Try it. Buy the pair, which is cheap, and sell the share, which is dear. But you have no share. You must borrow one, and the owners of SYB202 ask a rent of 12 % a year. Three months of that rent, on 100 dollars, are 2.96. The options knew it to the cent.

::: statement What prices say without a model
A **European** option can be used on its last day only. A European call and put on one share, with strike $K$ and $T$ years to live, cost $C$ and $P$. Let $D$ be today's price of one dollar at expiry. Let $F$ be the **forward**: the price agreed today for the share, paid at expiry. Write $x^+$ for the larger of $x$ and zero. If the prices leave no free money, then

$$ {#eq:parity}
C - P = D\,(F - K).
$$

The call lies between $D(F-K)^+$ and $DF$, and the put between $D(K-F)^+$ and $DK$. As the strike rises, the call gets cheaper, by at most $D$ for each dollar, and its price curve bends upwards.

Let interest be $r$ a year, and let lending the share out earn a rent of $f$ a year. If the share costs $S$ and pays no dividend, then $D = e^{-rT}$ and $F = S\,e^{(r-f)T}$.
:::

::: proof Two things that pay the same cost the same
**Parity.** At expiry the share stands at $S_T$. A call less a put pays $S_T - K$, above the strike and below it. An agreement to buy at $F$, together with $F - K$ dollars at expiry, pays $S_T - F + F - K$, which is the same. The agreement costs nothing today and the dollars cost $D(F-K)$.

**Bounds.** A call pays at least nothing, at least $S_T - K$, and at most $S_T$. Those three payments are worth $0$, $D(F-K)$ and $DF$ today. A put pays at least nothing, at least $K - S_T$, and at most $K$.

**Slope and bend.** For $K_1 < K_2$ the call at $K_1$ pays more than the one at $K_2$, but never by more than $K_2 - K_1$. And one call at $K-h$ less two at $K$ plus one at $K+h$ never pays less than zero, so it cannot cost less. That is what bending upwards means.

**Forward.** Borrow money and buy $e^{-fT}$ shares. Lend them out and turn the rent into more shares. At expiry you own one share and owe $S\,e^{-fT}e^{rT}$. So an agreement to deliver the share for more is free money. An agreement to receive it for less is free money too: borrow the share, pay the rent, sell it, and lend out what it brings.
:::

## One line holds the whole chain

All options on a share with one expiry are its **chain**. Plot $C - P$ against the strike, for the whole chain at once. By [eq:parity] it is a straight line. Its slope is $-D$, and it crosses zero at the forward. Everything that sets calls apart from puts is in those two numbers.

::: example The chain of SYB202
Nine strikes from 80 to 120, each with a bid, which buyers offer, and an ask, which sellers want. A straight line through the middles has a slope of −0.990 and crosses zero at 98.03. So a dollar in three months costs 99.0 cents today, which is interest of 3.9 % a year. The forward stands 2.95 dollars below the 100.98 of interest alone, which is a rent of 11.9 % a year. The market was built with 4 and 12.
:::

::: pitfall A forward is no forecast
The options say 98.03 for a share that costs 100, and nobody had to expect a loss for that. The forward is a bill: interest added, rent taken off. A dividend works like a rent. A share about to pay 2 dollars has a forward 2 dollars lower, and nobody is gloomy about it. Whether such a share will trail the others is a question of its own, for [module 5](/lab/option-implied-information/#implied-signals-rent).
:::

::: practice First the line, then everything else
- Read $D$ and $F$ from the chain before any volatility. Use strikes near the forward, **at the money**, where both quotes are narrow.
- Compare $F$ with $S/D$. What is missing is dividends and rent. Look the dividends up; the rest is rent.
- Write: "The three-month forward is 98.03. With interest of 3.9 % and no dividend, that is a rent of 11.9 % a year."
:::

::: aside What was made of it
Merton derived the bounds in 1973 from no more than the assumption that people prefer more to less [@merton1973]. Stoll had written down parity in 1969 [@stoll1969].

Ofek, Richardson and Whitelaw compared option prices with rents for many American shares. Where the textbook's parity fails, it fails on the side of the rent, and by more when the rent is high [@ofek2004]. The slope has its own story. Van Binsbergen, Diamond and Grotteria read it as an interest rate that nobody quotes. It lies about 0.4 points above that of Treasuries, which people also hold for their convenience [@vanbinsbergen2022].
:::

```python check
import numpy as np
from math import exp, log
from scipy.special import ndtr
S, r, f, T = 100, 0.04, 0.12, 0.25
D, F = exp(-r*T), 100*exp((r - f)*T)
w = (0.32**2*T + 0.06**2)**0.5
def black(K, sign):
    d = np.log(F/K)/w + w/2
    return D*sign*(F*ndtr(sign*d) - K*ndtr(sign*(d - w)))
assert (round(black(100, 1), 2), round(black(100, -1), 2)) == (5.74, 7.70)
assert round(black(100, 1) - black(100, -1), 2) == -1.96
assert round(S - 100*D, 2) == 1.0 and round(S*(1 - exp(-f*T)), 2) == 2.96
strike = np.arange(80, 121, 5.0)
bid_c = [18.45, 14.45, 10.90, 8.00, 5.65, 3.85, 2.55, 1.65, 1.00]
ask_c = [19.00, 14.85, 11.25, 8.25, 5.80, 4.00, 2.70, 1.75, 1.10]
bid_p = [0.80, 1.70, 3.10, 5.00, 7.60, 10.70, 14.30, 18.25, 22.50]
ask_p = [0.90, 1.80, 3.20, 5.20, 7.85, 11.00, 14.65, 18.75, 23.10]
for b, a, sign in ((bid_c, ask_c, 1), (bid_p, ask_p, -1)):
    fair = black(strike, sign)
    assert (np.array(b) < fair).all() and (fair < np.array(a)).all()
gap = (np.array(bid_c) + ask_c - bid_p - ask_p)/2
slope, level = np.polyfit(strike, gap, 1)
assert round(slope, 3) == -0.99 and round(-level/slope, 2) == 98.03
assert round(-100*log(-slope)/T, 1) == 3.9
assert round(100/-slope, 2) == 100.98
assert round(100/-slope + level/slope, 2) == 2.95
assert round(100*log(100/level)/T, 1) == 11.9
```

=== interactive | implied-volatility-line | One straight line
skills: implied.parity-forward
minutes: 5
level: advanced
param: rent | Rent of the share, % a year | 0 to 30 by 1 | 0
param: div | Dividend just before expiry, dollars | 0 to 4 by 0.5 | 0
param: rate | Interest, % a year | 0 to 8 by 0.5 | 4
param: months | Months to expiry | 1 to 12 by 1 | 3

Every dot is a strike: what the call costs, less what the put costs. The dotted line has interest in it and nothing else.

Raise the rent and watch where the dots cross zero. At which rent do the call and the put at 100 cost the same? Then take the rent away and do it with a dividend.

```python
import numpy as np
import matplotlib.pyplot as plt

rent, div, rate = {{rent}}/100, {{div}}, {{rate}}/100
T, share = {{months}}/12, 100
strike = np.arange(80, 121, 5)

# D is what a dollar at expiry costs today
D = np.exp(-rate*T)
textbook = share/D
forward = share*np.exp((rate - rent)*T) - div
gap = D*(forward - strike)        # call less put, by parity

plt.figure(figsize=(6, 3.7))
plt.axhline(0, color="C3", lw=0.8)
plt.plot(strike, D*(textbook - strike), color="C3", ls=":")
plt.plot(strike, gap, "o-", color="C1")
plt.plot([forward], [0], "o", color="C2", ms=9)
plt.text(forward, 2.5, f" forward {forward:.2f}", color="C2")
plt.xlabel("strike, dollars")
plt.ylabel("call less put, dollars")

at = D*(forward - 100)
word = f"{abs(at):.2f} {'more' if at > 0 else 'less'} than"
if abs(at) < 0.01:
    word = "the same as"
print(f"forward {forward:.2f}, interest alone {textbook:.2f}")
print(f"at 100 a call costs {word} a put")
print(f"slope {-D:.3f}: a dollar costs {100*D:.1f} cents")
```

At a rent equal to the interest the two cost the same. A dividend of one dollar does it too. The slope never cared about either: it belongs to interest alone.

A rent and a dividend move the line in the same way. So one chain cannot tell you which of the two it holds. The chain of the next expiry can: a rent grows with every month, and a dividend jumps on its day.

```python check
assert abs(share*np.exp(0.04*0.25) - 1 - 100) < 0.01
```

=== code | implied-volatility-chain | Read the rent out of the quotes
skills: implied.parity-forward, implied.implied-volatility
minutes: 11
level: advanced

The chain of SYB202 as a screen shows it, bids and asks included. The code draws the line, reads interest and rent, and then turns every price into a volatility. It does that twice: once with the textbook's forward, once with the chain's own.

A call and a put with one strike should give one volatility. How far apart do you expect them to be if the forward is wrong by three dollars?

```python
import numpy as np
import matplotlib.pyplot as plt
from scipy.special import ndtr

# SYB202, three months to expiry, the share at 100: bid, ask
strike = np.arange(80, 121, 5.0)
call = np.array([[18.45, 19.00], [14.45, 14.85], [10.90, 11.25],
                 [8.00, 8.25], [5.65, 5.80], [3.85, 4.00],
                 [2.55, 2.70], [1.65, 1.75], [1.00, 1.10]]).mean(1)
put = np.array([[0.80, 0.90], [1.70, 1.80], [3.10, 3.20],
                [5.00, 5.20], [7.60, 7.85], [10.70, 11.00],
                [14.30, 14.65], [18.25, 18.75], [22.50, 23.10]]).mean(1)
share, T = 100, 0.25

# parity is a straight line: its slope is -D, its zero the forward
slope, level = np.polyfit(strike, call - put, 1)
D, forward, textbook = -slope, level/-slope, share/-slope
print(f"interest {-np.log(D)/T:.1%} a year")
print(f"forward {forward:.2f}, the textbook says {textbook:.2f}")
print(f"rent {np.log(textbook/forward)/T:.1%} a year")

def volatility(price, F, sign):
    # halve the interval sixty times; the next stage does better
    low, high = np.full(9, 1e-6), np.full(9, 5.0)
    for _ in range(60):
        mid = (low + high)/2
        w = mid*np.sqrt(T)
        d = np.log(F/strike)/w + w/2
        value = sign*(F*ndtr(sign*d) - strike*ndtr(sign*(d - w)))
        cheap = D*value < price
        low, high = np.where(cheap, mid, low), np.where(cheap, high, mid)
    return np.where(mid > 0.001, 100*mid, np.nan)

plt.figure(figsize=(6, 3.7))
print("volatility at 100, %      call   put")
for F, colour, name in ((textbook, "C2", "the textbook's forward"),
                        (forward, "C1", "the chain's own")):
    c, p = volatility(call, F, 1), volatility(put, F, -1)
    plt.plot(strike, c, "o-", color=colour, label=name)
    plt.plot(strike, p, "s--", color=colour)
    print(f"{name:24}{c[4]:6.1f}{p[4]:6.1f}")
plt.xlabel("strike, dollars (circles calls, squares puts)")
plt.ylabel("implied volatility, %")
plt.legend()
```

With the textbook's forward the call says 26 % and the put 41 %: fifteen points apart, for one share, one strike and one day. The two lowest calls have no volatility at all, because they cost less than their lower bound.

With the forward out of the chain all eighteen prices fall on one curve, near 34 %. Nothing was learned about the future in that step. A rent was moved to where it belongs. In [module 5](/lab/option-implied-information/#implied-signals-rent) the same fifteen points come back, dressed up as a signal.

```python check
def both(F):
    return volatility(call, F, 1), volatility(put, F, -1)
c, p = both(textbook)
assert (round(c[4]), round(p[4])) == (26, 41) and 14.5 < p[4] - c[4] < 15.5
assert np.isnan(c[:2]).all() and not np.isnan(c[2:]).any()
c, p = both(forward)
assert abs(np.r_[c, p] - 34.2).max() < 0.4
```

=== read | implied-volatility-language | A wrong formula that everybody speaks
skills: implied.implied-volatility
minutes: 11
level: advanced

SYA101 is a fund that holds a whole invented market. It stands at 100, and so does its forward. Which of these is its dearest option?

| Option on SYA101 | Price | Volatility |
|---|---|---|
| Call at 100, three months | 3.45 | 17.3 % |
| Call at 100, one year | 7.09 | 17.8 % |
| Put at 85, three months | 0.28 | 21.4 % |

In dollars the put is the cheapest thing on the list. Anyone who trades options calls it the dearest. The last column says why, and the price column cannot: a far strike and a short life make everything look cheap.

Black and Scholes gave the world a formula for an option on a share whose logarithm spreads like a normal curve, at a known speed [@black1973]. No share does that. The formula is used every second all the same. Traders put in whatever number makes it return the price they see. Rebonato has the line for it: the wrong number in the wrong formula, to get the right price. So it is not a theory of shares any more. It is a **unit**, like a price for a square metre.

::: statement Black's formula as a unit
Take a forward $F$, a strike $K$ and a price paid at expiry. Let the share end at $S_T$, where $S_T$ has the average $F$ and $\log S_T$ is normal with the spread (the standard deviation) $\sigma\sqrt T$. Then the average payment of a call is, with $\Phi$ for the normal distribution function and $\phi$ for its density,

$$ {#eq:black}
\begin{aligned}
c(\sigma) &= F\,\Phi(d_1) - K\,\Phi(d_2), \\
d_1 &= \frac{\log(F/K)}{\sigma\sqrt T} + \frac{\sigma\sqrt T}{2}, \qquad d_2 = d_1 - \sigma\sqrt T.
\end{aligned}
$$

Black wrote it in this form, for forwards [@black1976].

1. $c$ rises with $\sigma$, from the lower bound $(F-K)^+$ to the upper bound $F$. So every price between the bounds belongs to exactly one $\sigma$, its **implied volatility**.
2. A put has the same one as the call at its strike, if the forward is right.
3. The curve is steepest at

$$ {#eq:start}
\sigma^{*} = \sqrt{\,2\,\abs{\log(F/K)}\,/\,T\,}.
$$

It bends up before that point and down after it. Newton's method, started at $\sigma^*$, walks to the answer without ever stepping past it.
:::

::: proof One average, one slope, one bend, and why Newton cannot miss
**The average.** Let $w = \sigma\sqrt T$ and $S_T = F e^{wX - w^2/2}$ with $X$ standard normal. The call pays when $X > -d_2$, which has the chance $\Phi(d_2)$. The part of the average of $S_T$ that lies there is $F\,\Phi(d_2 + w)$, because $e^{wx - w^2/2}\phi(x) = \phi(x - w)$. And $d_2 + w = d_1$. Take off $K$ times the chance.

**The slope.** First, $F\phi(d_1) = K\phi(d_2)$, because $(d_1^2 - d_2^2)/2 = w\,(d_1+d_2)/2 = \log(F/K)$. Differentiate $c$. The terms with $\partial d_1/\partial\sigma$ and $\partial d_2/\partial\sigma$ carry equal weights with opposite signs, and $d_1 - d_2 = \sigma\sqrt T$. What stays is

$$
c'(\sigma) = F\,\phi(d_1)\,\sqrt T \;>\; 0.
$$

As $\sigma \to 0$, both $d$ go to $+\infty$ if $F > K$ and to $-\infty$ if $F < K$, which gives $(F-K)^+$. As $\sigma \to \infty$, $d_1 \to \infty$ and $d_2 \to -\infty$, which gives $F$.

**The put.** By parity it is $c(\sigma) - (F - K)$. The same $\sigma$ solves both.

**The bend.** From the definition, $\partial d_1/\partial\sigma = -d_2/\sigma$. So the logarithm of the slope changes at the rate $-d_1\cdot(-d_2/\sigma) = d_1d_2/\sigma$. And

$$
d_1 d_2 = \frac{\log^2(F/K)}{\sigma^2T} - \frac{\sigma^2T}{4},
$$

which is positive below $\sigma^*$ and negative above it.

**Newton.** Suppose the price asks for a $\sigma$ above $\sigma^*$. There the curve bends down, so its tangent lies above it. The tangent reaches the price before the curve does: the step goes the right way and stops short. The same holds at the next point. If the answer lies below $\sigma^*$, the curve bends up and its tangent lies below it. Walking down, the tangent again meets the price first. So the steps march to the answer from one side. They can stop only where the price is matched, because the slope is never zero.
:::

That start is due to Manaster and Koehler [@manaster1982]. It matters. Take a put at 60 on a share at 100, three months out, worth 14.5 cents at a volatility of 50 %. Newton started at 20 % lands at 437,000 % on its first step. Take 4,000 options at random: lives from a day to three years, volatilities from 5 to 300 %, strikes mostly within four spreads of the forward. A start at 30 % loses one in three. The start of [eq:start] loses none and needs seven steps on average. Jäckel begins from a cleverer guess and needs as few as two [@jaeckel2015].

::: example Two numbers to carry in your head
At the money the price is close to $0.4\,F\,\sigma\sqrt T$, since $\phi(0) = 0.399$. So 3.45 for three months at 100 is a volatility of $3.45/(0.399 \times 100 \times 0.5) = 17.3\,\%$. And 16 % a year is 1 % a day, because a year has about $16^2$ trading days.
:::

::: pitfall A volatility made of dust
The call of SYB202 at 80 is quoted at 18.45 to 19.00. Its volatility lies between 31 and 37 %. The put at the same strike is quoted at 0.80 to 0.90, which is 33.5 to 34.7 %. They measure the same thing. The call is mostly share, and its wide quote buries the little that depends on volatility.

Farther in, nothing is left. With the forward at 100, a call at 70 with three months to live and a true volatility of 20 % is worth 30.0004. One cent more, and the formula says 26 %.
:::

::: practice How to quote one
- At each strike use the option that is out of the money: puts below the forward, calls above.
- Give the volatility of the bid and of the ask. The distance between them is your measurement error.
- Say strike, expiry and forward with every volatility. "The volatility of SYB202" is not a number until you do.
- Do not call it a forecast. It is a price in a convenient unit. What the market pays above what comes is the subject of [module 3](/lab/option-implied-information/#implied-premium-record).
:::

```python check
import numpy as np
from math import exp, factorial, log
from scipy.optimize import brentq
from scipy.special import ndtr
def black(s, F, K, T, sign=1):
    w = s*np.sqrt(T)
    d = np.log(F/K)/w + w/2
    slope = F*np.exp(-d*d/2)/np.sqrt(2*np.pi)*np.sqrt(T)
    return sign*(F*ndtr(sign*d) - K*ndtr(sign*(d - w))), slope
def fund(K, T, sign):
    loss, out = 1 - exp(-0.10 + 0.06**2/2), 0
    for n in range(14):
        F = 100*exp(loss*T + n*(-0.10 + 0.06**2/2))
        s = ((0.14**2*T + n*0.06**2)/T)**0.5
        out += exp(-T)*T**n/factorial(n)*black(s, F, K, T, sign)[0]
    return out
def implied(p, F, K, T, sign):
    return brentq(lambda s: black(s, F, K, T, sign)[0] - p, 1e-4, 9)
for K, T, sign, p, v in ((100, .25, 1, 3.45, 17.3), (100, 1, 1, 7.09, 17.8),
                         (85, .25, -1, 0.28, 21.4)):
    price = fund(K, T, sign)
    assert round(price, 2) == p, price
    assert round(100*implied(price, 100, K, T, sign), 1) == v
put, slope = black(0.5, 100, 60, 0.25, -1)
assert round(put, 3) == 0.145
v, s = black(0.2, 100, 60, 0.25, -1)
assert round(100*(0.2 + (put - v)/s), -3) == 437000
F, D = 98.0199, exp(-0.01)
for sign, lo, hi, told in ((1, 18.45, 19.0, (31, 37)),
                           (-1, 0.80, 0.90, (33.5, 34.7))):
    got = [100*implied(x/D, F, 80, .25, sign) for x in (lo, hi)]
    assert np.allclose(got, told, atol=0.5 if sign > 0 else 0.06), got
deep = black(0.2, 100, 70, 0.25)[0]
assert round(deep, 4) == 30.0004
assert round(100*implied(deep + 0.01, 100, 70, .25, 1)) == 26
assert round(3.45/(0.399*100*0.5), 3) == 0.173
rng = np.random.default_rng(0)
n = 4000
T = np.exp(rng.uniform(np.log(1/365), np.log(3), n))
true = np.exp(rng.uniform(np.log(0.05), np.log(3), n))
K = 100*np.exp(2*rng.normal(size=n)*true*np.sqrt(T))
sign = np.where(K >= 100, 1, -1)
price = black(true, 100, K, T, sign)[0]
use = price > 0
def newton(s):
    s, steps = s.copy(), np.zeros(n)
    with np.errstate(all="ignore"):
        for _ in range(60):
            value, slope = black(s, 100, K, T, sign)
            step = (price - value)/slope
            moving = abs(step) > 1e-10
            steps += moving
            s = np.where(moving, s + step, s)
    return abs(s - true) < 1e-6, steps
good, steps = newton(np.sqrt(2*abs(np.log(100/K))/T))
assert good[use].all() and 6 < steps[use].mean() < 8
bad, _ = newton(np.full(n, 0.3))
assert 0.30 < 1 - bad[use].mean() < 0.36, 1 - bad[use].mean()
```

=== codechallenge | implied-volatility-solver | An inversion that cannot miss
skills: implied.implied-volatility
minutes: 14
level: advanced

Write `volatility`, which turns a price, paid at expiry, back into its volatility. A price on or outside the bounds of the first lesson gets `nan`. Inside them, start Newton at the steepest point and walk. At the money that point is zero, so never start below 0.0001.

`sign` is 1 for a call and −1 for a put. `black` gives you the price and its slope.

```python starter
import numpy as np
from scipy.special import ndtr

def black(s, F, K, T, sign):
    w = s*np.sqrt(T)
    d = np.log(F/K)/w + w/2
    price = sign*(F*ndtr(sign*d) - K*ndtr(sign*(d - w)))
    slope = F*np.exp(-d*d/2)/np.sqrt(2*np.pi)*np.sqrt(T)
    return price, slope

def volatility(price, F, K, T, sign):
    lowest, highest = ..., ...
    if not lowest < price < highest:
        return np.nan
    # start where the curve is steepest
    s = ...
    for _ in range(100):
        value, slope = black(s, F, K, T, sign)
        step = ...
        s = s + step
        if abs(step) < 1e-12:
            break
    return s
```

```python tests
hard = black(0.5, 100, 60, 0.25, -1)[0]
got = volatility(hard, 100, 60, 0.25, -1)
assert got is not None and np.isclose(got, 0.5), "a put at 60 has 50 %"
assert np.isnan(volatility(2.9, 100, 97, 0.25, 1)), "2.90 is below 100 - 97"
assert np.isnan(volatility(61.0, 100, 60, 0.25, -1)), "a put pays at most K"
assert np.isclose(volatility(3.98776, 100, 100, 0.25, 1), 0.2, atol=1e-6)
rng = np.random.default_rng(2)
walked, plain = 0, black
def black(*a):
    global walked
    walked += 1
    return plain(*a)
for _ in range(300):
    T, s = np.exp(rng.uniform(-5.5, 1)), np.exp(rng.uniform(-3, 1))
    K = 100*np.exp(1.5*rng.normal()*s*np.sqrt(T))
    sign = 1 if K >= 100 else -1
    back = volatility(plain(s, 100, K, T, sign)[0], 100, K, T, sign)
    assert np.isclose(back, s, atol=1e-7), f"lost at K={K:.1f}, s={s:.3f}"
print("300 options of all kinds, none lost")
print(f"{walked/300:.1f} looks at the formula for each")
```

```python solution
import numpy as np
from scipy.special import ndtr

def black(s, F, K, T, sign):
    w = s*np.sqrt(T)
    d = np.log(F/K)/w + w/2
    price = sign*(F*ndtr(sign*d) - K*ndtr(sign*(d - w)))
    slope = F*np.exp(-d*d/2)/np.sqrt(2*np.pi)*np.sqrt(T)
    return price, slope

def volatility(price, F, K, T, sign):
    lowest = max(sign*(F - K), 0)
    highest = F if sign == 1 else K
    if not lowest < price < highest:
        return np.nan
    s = max(np.sqrt(2*abs(np.log(F/K))/T), 1e-4)
    for _ in range(100):
        value, slope = black(s, F, K, T, sign)
        step = (price - value)/slope
        s = s + step
        if abs(step) < 1e-12:
            break
    return s
```

hint: The lower bound is `max(sign*(F - K), 0)`. A call costs less than `F`, a put less than `K`.
hint: The start is `np.sqrt(2*abs(np.log(F/K))/T)`, lifted to 0.0001 if it is smaller.
hint: Newton's step is what is missing, over the slope: `(price - value)/slope`.
success: You did not search. You started at the one place from which every road leads home.

=== read | implied-volatility-early | The right to hurry
skills: implied.parity-forward
minutes: 10
level: advanced

SYC303 is the easy sister of SYB202. It has the same volatility and pays no dividend either. Its shares can be borrowed for nothing.

Its options are American: the holder may use them on any day, not only at the end. Options on shares listed in America usually are of this kind. Now read the rent from calls and puts, strike by strike, as the first lesson taught.

| Strike | Rent read on SYC303, where there is none | Rent read on SYB202, where it is 12 % |
|---|---|---|
| 80 | 0.0 % | 6.6 % |
| 100 | 0.3 % | 11.2 % |
| 120 | 1.7 % | 11.9 % |

Both columns are wrong, at opposite ends. What you read there is the price of the right to hurry.

::: statement What the right to hurry does
Interest is not negative. The share pays no dividend and may earn a rent $f \ge 0$. American options cost $C_A$ and $P_A$, European ones $C$ and $P$. Then:

1. With no rent, an American call is never worth using before expiry, so $C_A = C$.
2. If interest is above zero, an American put can be worth more than $P$, even with no rent.
3. Parity is no longer an equation but a corridor:

$$ {#eq:corridor}
S\,e^{-fT} - K \;\le\; C_A - P_A \;\le\; S - K\,e^{-rT}.
$$
:::

::: proof Wait, unless waiting costs you
**The call.** By the bounds of the first lesson with $f = 0$, a living call is worth at least $S - Ke^{-rT}$. Used today it brings $S - K$, which is not more. A right that is worth more alive is not used.

**The put.** Let the share fall to nearly nothing. Used today, the put brings $K$. Waiting cannot bring more than $K$, and it brings it later. So for a low enough share the holder does not wait.

**The upper side.** Hold the American put and one share, and owe $Ke^{-rT}$. Compare with the American call. If its holder uses it at time $t$, you receive $K$ for your share. You owe $Ke^{-r(T-t)}$, which is no more, and the put is left over. If the holder waits, put and share end up worth at least $K$ and at least the share. That covers the debt and the call. So $P_A + S - Ke^{-rT} \ge C_A$.

**The lower side.** Hold the American call and $K$ in cash, and owe $e^{-fT}$ borrowed shares, a debt that grows by the rent to at most one share. Compare with the American put. If its holder uses it at time $t$, you pay $K$ of your cash and get a share, which covers the debt. If the holder waits, call and cash are worth at least the share and at least $K$. So $C_A + K - Se^{-fT} \ge P_A$.
:::

For SYB202 at a strike of 100 the corridor is 3.95 dollars wide. The number you wanted to read, the rent, is 2.96. Parity alone will not do.

## Where the hurry sits

A right to hurry is worth something only where using the option already pays a lot, deep **in the money**. Only there is the end as good as decided.

**Without a rent** the put is the impatient one: its holder would rather have the strike today and earn interest on it. Puts are deep in the money at high strikes. So read easy shares at low strikes.

**With a rent above the interest** the call is the impatient one: its holder would rather have the share today and collect the rent. Calls are deep in the money at low strikes. So read dear shares at high strikes.

At the money you are off by less than a point either way. That is a fair compromise for short lives. Over a year the error on SYB202 grows to more than a point.

::: pitfall A rent that belongs to nobody
A report reads the rent of a thousand shares, each at the highest strike of its chain, and calls half of them hard to borrow. They are not. It has found interest, seen through American puts. The sign that gives it away: the "rent" grows with the strike.
:::

::: practice Take the hurry out
- Read the forward near the money and at short lives first.
- If more is at stake, value both options with a tree, once American and once European. Subtract the difference, read the rent again, and repeat until it stands still. The next stage does it.
- A large dividend shortly before expiry makes calls hurry too. Look at the calendar.
- Index options are often European. Then parity is an equation again.
:::

```python check
import numpy as np
def tree(K, rent, sign, early, n=400, S=100., r=0.04, T=0.25, vol=0.34):
    up = np.exp(vol*np.sqrt(T/n))
    p = (np.exp((r - rent)*T/n) - 1/up)/(up - 1/up)
    v = np.maximum(sign*(S*up**np.arange(-n, n + 1, 2.) - K), 0)
    for m in range(n - 1, -1, -1):
        v = np.exp(-r*T/n)*(p*v[1:] + (1 - p)*v[:-1])
        if early:
            v = np.maximum(v, sign*(S*up**np.arange(-m, m + 1, 2.) - K))
    return v[0]
for rent, told in ((0.0, (0.0, 0.3, 1.7)), (0.12, (6.6, 11.2, 11.9))):
    for K, x in zip((80., 100., 120.), told):
        c, q = tree(K, rent, 1, True), tree(K, rent, -1, True)
        F = K + (c - q)*np.exp(0.01)
        assert abs(100*(0.04 - np.log(F/100)/0.25) - x) < 0.06
        assert 100*np.exp(-rent/4) - K <= c - q <= 100 - K*np.exp(-0.01)
        if rent == 0:
            assert abs(c - tree(K, rent, 1, False)) < 1e-9
wide = (100 - 100*np.exp(-0.01)) - (100*np.exp(-0.03) - 100)
assert round(wide, 2) == 3.95
c, q = [tree(100., 0.12, s, True, T=1.0) for s in (1, -1)]
year = 0.04 - np.log((100 + (c - q)*np.exp(0.04))/100)
assert 1.0 < 100*(0.12 - year) < 1.4
```

=== code | implied-volatility-tree | Take the hurry out
skills: implied.parity-forward, implied.implied-volatility
minutes: 12
level: advanced

American prices of SYB202, whose rent is 12 %. The code reads the rent from them as if they were European. Then it asks a **tree** what the right to hurry was worth [@cox1979]. The share goes up or down by one small step, sixty times over, and the option is valued backwards from its last day. It is done once with the right to hurry and once without. The difference is taken off the price, and the rent is read again.

At which strike do you expect the cure to fail?

```python
import numpy as np
import matplotlib.pyplot as plt
from scipy.special import ndtr

strike = np.arange(80, 121, 5.0)
call = np.array([20.01, 15.46, 11.58, 8.40, 5.90, 4.02, 2.66, 1.70, 1.06])
put = np.array([0.84, 1.72, 3.11, 5.08, 7.66, 10.81, 14.45, 18.48, 22.80])
share, r, T, n = 100, 0.04, 0.25, 60
D = np.exp(-r*T)

def tree(sign, vol, rent, early):
    # one row for each strike; walk back from expiry in n steps
    up = np.exp(vol*np.sqrt(T/n))[:, None]
    grow = np.exp((r - rent)*T/n)[:, None]
    p = (grow - 1/up)/(up - 1/up)
    end = share*up**np.arange(-n, n + 1, 2)
    value = np.maximum(sign*(end - strike[:, None]), 0)
    for m in range(n - 1, -1, -1):
        value = p*value[:, 1:] + (1 - p)*value[:, :-1]
        value = value*np.exp(-r*T/n)
        if early:
            now = share*up**np.arange(-m, m + 1, 2)
            value = np.maximum(value, sign*(now - strike[:, None]))
    return value[:, 0]

def read(c, p):
    # parity gives the rent, the side out of the money the volatility
    F = strike + (c - p)/D
    sign = np.where(strike < F, -1, 1)
    price = np.where(strike < F, p, c)/D
    low, high = np.full(9, 0.01), np.full(9, 3.0)
    for _ in range(40):
        vol = (low + high)/2
        w = vol*np.sqrt(T)
        d = np.log(F/strike)/w + w/2
        v = sign*(F*ndtr(sign*d) - strike*ndtr(sign*(d - w)))
        cheap = v < price
        low, high = np.where(cheap, vol, low), np.where(cheap, high, vol)
    return r - np.log(F/share)/T, vol

rent, vol = read(call, put)
seen = rent
for _ in range(6):
    c, p = [tree(s, vol, rent, True) - tree(s, vol, rent, False)
            for s in (1, -1)]
    rent, vol = read(call - c, put - p)

print("strike  rent read  hurry in call  cured")
for k in (0, 2, 4, 8):
    print(f"{strike[k]:6.0f}{seen[k]:11.1%}{c[k]:15.2f}{rent[k]:7.1%}")
plt.figure(figsize=(6, 3.7))
plt.axhline(12, color="C3", ls=":")
plt.plot(strike, 100*seen, "o-", color="C2", label="read as if European")
plt.plot(strike, 100*rent, "o-", color="C1", label="without the hurry")
plt.xlabel("strike, dollars")
plt.ylabel("rent of the share, % a year")
plt.ylim(0, 14)
plt.legend()
```

From 85 upwards the cure works. At 80 it does not. That call costs 20.01, and used today it brings 20.00. It has become a share with an order to deliver it. One cent is left to say what the rent and the volatility are.

No method brings back what a price no longer contains.

```python check
assert abs(100*rent[2:] - 12).max() < 0.25, 100*rent
assert 100*rent[0] < 11.2 and abs(100*seen[0] - 6.6) < 0.1
assert abs(100*rent[1] - 12) < 0.4
```

=== numeric | implied-volatility-rent | Read a rent from two prices
skills: implied.parity-forward
minutes: 4
level: advanced

A share costs 50 and pays no dividend. Interest is 5 % a year. The European call and put at 50, with six months to live, cost 3.10 and 3.85. What rent, in per cent a year, do lenders of the share receive?

answer: 8.1
tol: 0.15
unit: %
hint: The forward is the strike plus call less put, carried to expiry.
hint: The rent is 5 % less the yearly growth from 50 to that forward.
explain: The forward is 50 − 0.75·e^0.025 = 49.23, below the 51.27 of interest alone. The gap is 4.05 % in half a year, so 8.1 % a year.

```python check
import numpy as np
F = 50 + (3.10 - 3.85)*np.exp(0.025)
assert round(F, 2) == 49.23 and round(50*np.exp(0.025), 2) == 51.27
assert round(100*np.log(50*np.exp(0.025)/F), 2) == 4.05
answer = 100*(0.05 - np.log(F/50)/0.5)
```

=== quiz | implied-volatility-dear | Sixty cents
skills: implied.implied-volatility
minutes: 3
level: advanced

A colleague buys puts at 80 on a share at 100. "The call at the money costs 4.00. These cost only 0.60, so I get my insurance cheaply." The call has a volatility of 20 %, the puts have 33 %. What do you answer?

- [ ] That is true: 0.60 is less than 4.00. :: It buys less, too. The two prices are for different things.
- [ ] One of the two is mispriced, as a share has one volatility. :: One share can have a different price for each part of its distribution.
- [ ] Both should be compared with the average volatility, 26.5 %. :: The average belongs to no option and to no part of the distribution.
- [x] For what they buy, the puts are the dear ones. :: Volatility corrects for strike and time, and theirs is far higher.
hint: Which column allows for the distance of the strike?
explain: A price in dollars mixes how far, how long and how dear. The volatility keeps the last.

=== multi | implied-volatility-means | What 30 % says
skills: implied.implied-volatility
minutes: 4
level: advanced

A European option has an implied volatility of 30 %. The forward was read from its own chain. Which statements follow? Choose every one that does.

- [x] Black's formula with 30 % returns its price. :: That is the definition.
- [x] The other option at the same strike has 30 % as well. :: Parity with the right forward forces it.
- [ ] The market expects the share to move by 30 % in a year. :: That would be a forecast. This is a price in another unit.
- [ ] Returns are taken to be normal. :: The formula is only a ruler. Different strikes show different numbers because returns are not normal.
- [x] If this option alone gets dearer, its volatility rises. :: Price and volatility rise together, and each price has one volatility.
hint: Ask of each statement whether it needs a belief about the share.
explain: Three statements are about the ruler and hold always. Two are about the world and do not follow from a price.

=== case | implied-volatility-free | Free money, says the spreadsheet
skills: implied.parity-forward
minutes: 7
level: advanced

A new colleague has built a sheet that compares calls and puts with the textbook's parity. It has found something. All options are European with three months to live, the strike is 100, and interest is 4 %.

| Share | Price | Call less put | Textbook | "Free money" |
|---|---|---|---|---|
| SYA101 | 100.00 | 0.00 | 1.00 | 1.00 |
| SYB202 | 100.00 | −1.96 | 1.00 | 2.96 |
| SYC303 | 100.00 | 1.00 | 1.00 | 0.00 |

Under the table stands: "Buy the pair on SYB202, sell the share short, and collect 2.96 without risk."

step: What do you ask first about SYB202?
- [x] What does it cost to borrow the share? :: The plan sells a share that must be borrowed first, and its owner names a price.
- [ ] Which volatility went into the formula? :: There is no volatility in parity. It cannot be the reason.
- [ ] Is the difference statistically significant? :: These are prices, not averages. They are what they are.
- [ ] Do the options trade often enough to trust their prices? :: A thin market widens the quotes. It does not lean to one side by three per cent.
explain: Follow the trade step by step. The one step that nobody priced is the loan of the share.

step: SYA101 is a fund, easy to borrow. Its line shows 1.00. What is the likeliest reason?
- [ ] A rent of 4 % a year. :: The shares can be had for nothing, so there is no rent to pay.
- [ ] Fear of a fall in the market. :: Fear raises calls and puts of one strike together, and their difference stays.
- [x] Dividends of about 1.00 before expiry. :: A dividend goes to whoever holds the share and lowers the forward by its amount.
- [ ] An error in the interest rate. :: The same rate gives exactly zero for SYC303.
explain: Dividend and rent look alike in a chain. A calendar tells them apart.

step: Is there anybody who can keep the 2.96?
- [ ] Nobody, because these prices leave no free money. :: They leave none to those who must borrow. Some people need not.
- [x] Owners who sell their share and buy the pair. :: In three months they have a share again, and 2.96 more than by waiting.
- [ ] Anybody who buys the pair and does nothing else. :: They own the share in three months at a fair forward. That is a position, not a profit.
- [ ] The seller of the call, who collects the premium. :: The seller gets the same low price as everyone else.
explain: The rent is real money. It goes to those who own the share and either lend it or replace it.

```python check
import numpy as np
D = np.exp(-0.01)
assert round(100 - 100*D, 2) == 1.0
assert round(100*np.exp(-0.03) - 100*D, 2) == -1.96
```
