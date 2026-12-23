---
course: implied
module: implied-density
title: 2 · The distribution inside the prices
summary: A whole chain of options is a whole distribution. How to read it out of quotes that are off by a cent, and where the reading ends.
---

=== read | implied-density-idea | Two cents are a probability
skills: implied.density
minutes: 9
level: advanced

Forest is a fund that holds a whole invented market. It stands at 100, and so does its forward. Every price here is paid at expiry, which keeps interest out of the way. It is today's price over $D$, and $D$ is read from the chain as in [module 1](/lab/option-implied-information/#implied-volatility-parity).

Here are three calls with three months to live.

| Strike | Price of the call |
|---|---|
| 89 | 11.585 |
| 90 | 10.699 |
| 91 | 9.833 |

Buy the first, sell two of the second, buy the third. Such a package is called a **butterfly**. It costs 11.585 − 21.398 + 9.833, which is 0.020. Two cents. What does it pay?

If the fund ends at 90, the first call pays a dollar and the others nothing. Away from 90 the payment fades, and at 89 and at 91 it is gone. So the package is a ticket on "about 90", and it costs two cents on the dollar. The options price the fund at about 2 % to end within half a dollar of 90.

Ask the same at every strike.

| About | 85 | 90 | 95 | 100 | 105 | 110 |
|---|---|---|---|---|---|---|
| Priced chance of that dollar | 0.9 % | 1.9 % | 3.6 % | 4.9 % | 4.2 % | 2.4 % |

No ticket may cost less than nothing. And one ticket on every whole dollar pays exactly one dollar in all, wherever the fund ends. So the prices are never negative and add up to one. That is all a distribution is, and nobody had to say what shape it has. It is not a bell. A normal curve for the logarithm, with the same spread (the same standard deviation), would put 0.8 % below 80. These prices put 2.2 % there.

::: statement The second derivative is the density
Let $C(K)$ be the price, paid at expiry, of the call with strike $K$. Let $Q$ be the law in the prices, and let $S_T$ have the density $q$ under it. Then

$$ {#eq:bl}
Q(S_T > K) = -C'(K), \qquad q(K) = C''(K).
$$

Written with the implied volatility $\sigma(K)$, let $k = \log(K/F)$ and let $v(k) = \sigma\sqrt T$ be the volatility over the whole life. Then

$$ {#eq:chance}
Q(S_T > K) = \Phi(d_2) - \phi(d_2)\,v'(k), \qquad d_2 = -\frac{k}{v} - \frac v2 .
$$
:::

The first line is due to Breeden and Litzenberger [@breeden1978]. In words: the slope of the price curve is a chance, and its bend is a density. A pair of calls a dollar apart is a bet on yes or no. A butterfly is a bet on one place.

::: proof Differentiate twice
A price is an average under $Q$, so

$$
C(K) = \int_K^\infty (s - K)\,q(s)\,ds .
$$

Raise $K$ a little. Every $s$ above $K$ loses the same amount, and the edge contributes nothing because $s - K$ is zero there. So $C'(K) = -\int_K^\infty q(s)\,ds$, which is minus the chance of ending above $K$. Differentiate once more and you get $q(K)$.

For the second line, $C(K) = c(K, v)$ is Black's formula with $v$ depending on $K$. At fixed $v$ its slope in $K$ is again minus the chance of ending above $K$, which is $\Phi(d_2)$ here. Its slope in $v$ is $F\phi(d_1) = K\phi(d_2)$, by the proof in [module 1](/lab/option-implied-information/#implied-volatility-language). Hence

$$
\begin{aligned}
C'(K) &= -\Phi(d_2) + K\phi(d_2)\,\frac{dv}{dK} \\
&= -\Phi(d_2) + \phi(d_2)\,v'(k),
\end{aligned}
$$

because $K\,dv/dK = dv/dk$.
:::

::: example Three points that the slope is worth
What do the options charge for ending below 90? The volatility at 90 is 19.9 %. Put it into $\Phi(-d_2)$ and you get 15.6 %. But the volatility at 89 is higher and at 91 lower. The curve of volatilities over the strikes, called the **smile**, slopes here. For that [eq:chance] takes 3.3 points off. The chance in the prices is 12.3 %.
:::

::: pitfall The probability on the screen
Many screens print $\Phi(d_2)$ and call it the chance of ending in the money. It leaves the slope out. Where volatility falls with the strike, the chance of ending below comes out too high. The error is largest where people look first: at puts a little out of the money.
:::

::: practice Ask for ranges
- Read the chance of a range from two pairs of calls. Neighbouring butterflies share their legs, so their errors cancel in the sum. Single points do not have that luck, as the next stage shows.
- Say "priced at". These are chances under $Q$, and [module 3](/lab/option-implied-information/#implied-premium-idea) shows how far they stand from what happens.
:::

::: aside What the crash of 1987 did
Jackwerth and Rubinstein read these distributions out of options on the S&P 500. Since the crash, they write, a decline of three standard deviations is about ten times as likely in the prices as under a lognormal law. One of four is about a hundred times as likely [@jackwerth1996]. Over a year these are losses of 36 % and 46 %. The slope of the smile is the trace.
:::

```python check
import numpy as np
from math import exp, factorial, log
from scipy.optimize import brentq
from scipy.special import ndtr
LOSS, T = 1 - exp(-0.10 + 0.06**2/2), 0.25
bell = lambda x: np.exp(-x*x/2)/np.sqrt(2*np.pi)
def parts(K):
    for n in range(14):
        F = 100*exp(LOSS*T + n*(-0.10 + 0.06**2/2))
        s = (0.14**2*T + n*0.06**2)**0.5
        d2 = np.log(F/K)/s - s/2
        yield exp(-T)*T**n/factorial(n), F, s, d2
call = lambda K: sum(p*(F*ndtr(d + s) - K*ndtr(d)) for p, F, s, d in parts(K))
under = lambda K: sum(p*ndtr(-d) for p, F, s, d in parts(K))
q = lambda K: sum(p*bell(d)/(K*s) for p, F, s, d in parts(K))
told = {89: 11.585, 90: 10.699, 91: 9.833}
assert {k: round(call(k), 3) for k in told} == told
fly = lambda K, h=1: call(K - h) - 2*call(K) + call(K + h)
assert round(fly(90), 2) == 0.02 and abs(fly(90) - q(90)) < 5e-5
row = {85: 0.9, 90: 1.9, 95: 3.6, 100: 4.9, 105: 4.2, 110: 2.4}
assert {k: round(100*q(k), 1) for k in row} == row
s = ((0.14**2 + 0.10**2 + 0.06**2)*T)**0.5
assert round(100*ndtr((log(80/100) + s*s/2)/s), 1) == 0.8
assert round(100*under(80), 1) == 2.2
def black(v, K):
    d = log(100/K)/v + v/2
    return 100*ndtr(d) - K*ndtr(d - v)
vol = lambda K: brentq(lambda v: black(v, K) - call(K), 1e-3, 3)
v = vol(90.0)
assert round(100*v/T**0.5, 1) == 19.9
d2 = -log(0.9)/v - v/2
slope = (vol(90.1) - vol(89.9))/log(90.1/89.9)
own, fix = 100*ndtr(-d2), 100*bell(d2)*slope
tickets = [fly(k) for k in range(2, 300)]
assert min(tickets) > -1e-9 and abs(sum(tickets) - 1) < 1e-6
off = [ndtr(log(k/100)/(w := vol(k)) + w/2) - under(k)
       for k in (85.0, 90.0, 95.0, 100.0, 105.0)]
assert max(off) == off[2]          # largest a little out of the money
assert (round(own, 1), round(fix, 1)) == (15.6, -3.3)
assert abs(own + fix - 100*under(90)) < 0.01 and round(100*under(90), 1) == 12.3
```

=== interactive | implied-density-dial | Butterflies in the noise
skills: implied.density
minutes: 6
level: advanced
param: noise | Error in each price, cents | 0 to 5 by 0.5 | 1
param: step | Width of a butterfly, dollars | 1 to 10 by 1 | 1
param: evening | Another evening | 1 to 20 by 1 | 3

The line is the truth in the prices of Forest. Each dot is a butterfly bought at prices that are a little off. A dot below zero is a promise of a negative chance.

Widen the butterflies until the dots follow the line. Say how wide that is with one cent of error, and then with four. And watch the last line of the output, which asks for a range and not for a point.

```python
import numpy as np
import matplotlib.pyplot as plt
from math import exp, factorial
from scipy.special import ndtr

noise, step = {{noise}}/100, int({{step}})
rng = np.random.default_rng(int({{evening}}))
T, quiet, size, spread = 0.25, 0.14, -0.10, 0.06
lift = 1 - exp(size + spread**2/2)

def market(K):
    # the fund's calls: a weighted sum of bells, one a number of falls
    call, density = 0, 0
    for n in range(12):
        p = exp(-T)*T**n/factorial(n)
        F = 100*exp(lift*T + n*(size + spread**2/2))
        s = np.sqrt(quiet**2*T + n*spread**2)
        d = np.log(F/K)/s - s/2
        call = call + p*(F*ndtr(d + s) - K*ndtr(d))
        density = density + p*np.exp(-d*d/2)/np.sqrt(2*np.pi)/(K*s)
    return call, density

K = np.arange(55, 136)
quoted = market(K)[0] + noise*rng.normal(size=len(K))
i = np.arange(15, 66)             # strikes from 70 to 120
fly = (quoted[i - step] - 2*quoted[i] + quoted[i + step])/step**2
truth = market(K[i])[1]

plt.figure(figsize=(6, 3.7))
plt.axhline(0, color="C3", lw=0.8)
plt.plot(K[i], 100*truth, color="C1")
plt.plot(K[i], 100*fly, "o", color="C0", ms=4)
plt.xlabel("strike, dollars")
plt.ylabel("priced chance of a dollar, %")

# the calls at 89 and at 91
pair = (quoted[34] - quoted[36])/2
print(f"{(fly < 0).mean():.0%} of the dots lie below zero")
print(f"typical error {100*np.std(fly - truth):.2f} points, "
      f"the peak is {100*truth.max():.2f}")
print(f"below 90, by one pair: {1 - pair:.1%} (true 12.3%)")
```

With one cent, butterflies five dollars wide look right. With four cents it takes seven or more, and then the peak comes out too low. A pair of calls, two dollars apart in the last line, asks for less. One cent moves its answer by 0.7 points out of 12.3, while a narrow dot at 90 moves by more than its own height.

```python check
assert round(100*2**0.5*0.01/2, 1) == 0.7
assert 6**0.5*0.01 > market(np.array([90.0]))[1][0] > 0.018
wide = lambda h, cents: 6**0.5*cents/h**2
assert wide(5, 1) < 0.1 < wide(5, 4) and wide(7, 4) < 0.21
```

=== read | implied-density-smooth | Smooth the volatilities, not the prices
skills: implied.density
minutes: 10
level: advanced

Take the prices of Forest and round them to the cent, as any exchange does. Nothing else is wrong with them. Now buy every butterfly that is one dollar wide, from 70 to 120. Of these 51 tickets, 15 are free and one costs less than nothing.

Give each price an error of about a cent instead, up or down. A quarter of the tickets are then below zero. With three cents it is 40 %, which is hardly better than tossing a coin. The information you want is the third decimal of a price that is good to two.

::: statement What noise does to a bend
Let every quoted price be the true one plus an independent error of spread $\eta$. For a step $h$ estimate the density by

$$ {#eq:fly}
\hat q(K) = \frac{C(K-h) - 2C(K) + C(K+h)}{h^2}.
$$

Its spread is $\sqrt6\,\eta/h^2$. Its bias is close to $h^2 q''(K)/12$. The two are best balanced at

$$
h^{*} = 2.33\,\Big(\frac{\eta}{\abs{q''(K)}}\Big)^{1/4},
$$

where the typical error is $0.64\sqrt{\eta\,\abs{q''(K)}}$.
:::

::: proof A variance, a Taylor series, a balance
The three errors enter with the weights 1, −2 and 1. Their variance is $(1 + 4 + 1)\,\eta^2$, divided by $h^4$.

Expand $C(K \pm h)$ around $K$. The odd terms cancel, and

$$
\begin{aligned}
&\frac{C(K-h) - 2C(K) + C(K+h)}{h^2} \\
&\qquad = C''(K) + \frac{h^2}{12}\,C''''(K) + \dots
\end{aligned}
$$

Here $C'' = q$ and $C'''' = q''$.

The mean squared error is $6\eta^2/h^4 + h^4 q''^2/144$. In $x = h^4$ this is smallest where both parts are equal: $x = \sqrt{864}\,\eta/\abs{q''}$. The fourth root of $\sqrt{864}$ is 2.33. Each part is then $0.204\,\eta\,\abs{q''}$, and the root of twice that is the error stated.
:::

At a strike of 90 and one cent of error the best butterfly is 5.5 dollars wide, though the strikes are one dollar apart. The error is 6 % of the density. And it shrinks with the *root* of $\eta$: quotes four times as good only halve it. Better data will not save this method.

## Move to a scale on which the truth is simple

From a strike of 80 to one of 115 the price of a call falls from 20 dollars to 12 cents. The bend hides in the third decimal. The volatilities of the same options run from 23 % to 16 %, along a line that is almost straight.

What is almost straight can be described with a few numbers. A few numbers fitted to many quotes average their errors away. By the [first lesson](/lab/option-implied-information/#implied-density-idea), a smooth curve of volatilities gives a smooth law. So fit there, and only then go back to prices and differentiate.

A favourite curve for one expiry is called SVI, for "stochastic volatility inspired" [@gatheral2014]. It speaks about the **total variance** $w = \sigma^2T$ at the log strike $k = \log(K/F)$:

$$ {#eq:svi}
w(k) = a + b\Big(\rho\,(k - m) + \sqrt{(k-m)^2 + s^2}\Big).
$$

It is two straight lines joined by a bend. The level is $a$ and the steepness $b$. The tilt is $\rho$, between −1 and 1. The bend sits at $m$ and is as round as $s$ is large.

::: example Fifteen quotes, five numbers
Three months out, Forest is quoted at strikes 2.50 apart from 80 to 115, with bids and asks 5 to 20 cents apart. Turn each middle into a volatility, weight it by how narrow its quote is, and fit [eq:svi].

| Chance of ending below | 80 | 85 | 90 | 95 |
|---|---|---|---|---|
| Out of the fitted curve | 2.1 % | 5.3 % | 12.3 % | 26.1 % |
| The truth in the prices | 2.2 % | 5.4 % | 12.3 % | 26.2 % |

Quotes that are ten cents wide, and chances that are right to within 0.2 points. The next stage does it.
:::

::: pitfall The curve knows no more than the quotes
In this fit the tilt $\rho$ runs into its limit of −1: the chain does not show where the right-hand line turns up. A plain parabola in the volatility also passes inside every one of the fifteen quotes. The two agree where there are quotes and part where there are none. For the chance below 65 the truth is 0.06 %, SVI says 0.08 % and the parabola 0.13 %. Beyond the last strike you are reading your curve, not the market.
:::

::: practice What to write down
- The lowest and the highest strike with a bid, and the share of the fitted law that lies outside them.
- The largest miss, in units of the quote's own width.
- The same chance out of a second family of curves. Where the two part, say that the quotes cannot tell.
:::

::: aside Other roads
Aït-Sahalia and Lo let the data draw the curve and name no shape for it [@aitsahalia1998]. Jackwerth and Rubinstein choose the smoothest law that fits, and find that several such rules give nearly the same law [@jackwerth1996]. Figlewski reviews the craft from its beginnings [@figlewski2018]. What decides between the roads is how far beyond the quotes you must go.
:::

```python check
import numpy as np
from math import exp, factorial
from scipy.special import ndtr
T, lift = 0.25, 1 - exp(-0.10 + 0.06**2/2)
def market(K):
    c, q = 0, 0
    for n in range(14):
        p = exp(-T)*T**n/factorial(n)
        F = 100*exp(lift*T + n*(-0.10 + 0.06**2/2))
        s = np.sqrt(0.14**2*T + n*0.06**2)
        d = np.log(F/K)/s - s/2
        c = c + p*(F*ndtr(d + s) - K*ndtr(d))
        q = q + p*np.exp(-d*d/2)/np.sqrt(2*np.pi)/(K*s)
    return c, q
K = np.arange(60, 131.0)
C, i = market(K)[0], np.arange(10, 61)
cents = np.round(C, 2)
fly = np.round(cents[i - 1] - 2*cents[i] + cents[i + 1], 2)
assert (len(i), (fly == 0).sum(), (fly < 0).sum()) == (51, 15, 1)
rng = np.random.default_rng(7)
for s, told in ((0.01, 0.26), (0.03, 0.40)):
    X = C + s*rng.normal(size=(4000, len(K)))
    d = X[:, i - 1] - 2*X[:, i] + X[:, i + 1]
    assert abs((d < 0).mean() - told) < 0.006
    assert abs(np.std(d - market(K[i])[1]) - 6**0.5*s) < 0.0005
assert round(864**0.125, 2) == 2.33 and round(6/864**0.5, 3) == 0.204
assert round((2*6/864**0.5)**0.5, 2) == 0.64
x, y = market(np.array([80.0, 115.0]))[0]
assert (round(x), int(100*y)) == (20, 12), (x, y)
a, b, c = market(np.array([89.0, 90.0, 91.0]))[1]
best = 864**0.125*(0.01/abs(a - 2*b + c))**0.25
assert round(best, 1) == 5.5
assert round(0.64*(0.01*abs(a - 2*b + c))**0.5/b, 2) == 0.06
```

=== code | implied-density-chain | Fifteen quotes, one distribution
skills: implied.density, implied.smile-arbitrage
minutes: 12
level: advanced

The chain of Forest, three months out: puts below the forward, calls above. The code turns quotes into volatilities, fits the five numbers of SVI, and differentiates the curve. The dots are what butterflies from the raw quotes would say.

Before you run it, name the strike at which you trust the dots least.

```python
import numpy as np
import matplotlib.pyplot as plt
from scipy.optimize import least_squares
from scipy.special import ndtr

strike = np.arange(80, 116, 2.5)
bid = np.array([0.05, 0.15, 0.20, 0.40, 0.65, 1.00, 1.55, 2.30,
                3.35, 2.20, 1.40, 0.80, 0.45, 0.20, 0.10])
ask = np.array([0.15, 0.20, 0.30, 0.50, 0.75, 1.15, 1.70, 2.50,
                3.55, 2.35, 1.50, 0.90, 0.55, 0.30, 0.15])
F, T, mid = 100, 0.25, (bid + ask)/2
k, sign = np.log(strike/F), np.where(strike < F, -1, 1)

def spread(price):
    # the volatility over the whole life, found by halving
    low, high = np.full(15, 1e-4), np.full(15, 2.0)
    for _ in range(50):
        v = (low + high)/2
        d = -k/v + v/2
        value = sign*(F*ndtr(sign*d) - strike*ndtr(sign*(d - v)))
        low = np.where(value < price, v, low)
        high = np.where(value < price, high, v)
    return v

def svi(p, k):
    # total variance, its slope and its bend
    a, b, rho, m, s = p
    r = np.sqrt((k - m)**2 + s*s)
    return a + b*(rho*(k - m) + r), b*(rho + (k - m)/r), b*s*s/r**3

v, width = spread(mid), spread(ask) - spread(bid)
miss = lambda p: (np.sqrt(svi(p, k)[0]) - v)/width
fit = least_squares(miss, [0.004, 0.05, -0.5, 0, 0.1],
                    bounds=([0, 0, -0.999, -1, 0.01], [1, 1, 0.999, 1, 1]),
                    x_scale=[0.01, 0.1, 0.5, 0.1, 0.1]).x

def law(K):
    # the chance of ending below K, and the density at K
    x = np.log(K/F)
    w, w1, w2 = svi(fit, x)
    d2 = -x/np.sqrt(w) - np.sqrt(w)/2
    bell = np.exp(-d2**2/2)/np.sqrt(2*np.pi)
    g = (1 - x*w1/(2*w))**2 - w1**2/4*(1/w + 1/4) + w2/2
    return ndtr(-d2) + bell*w1/(2*np.sqrt(w)), g*bell/np.sqrt(w)/K

print(f"largest miss: {abs(miss(fit)).max():.2f} of a quote's width")
for K in (80, 85, 90, 95):
    print(f"below {K}: priced at {law(K)[0]:.1%}")

call = mid + np.where(strike < F, F - strike, 0)
fly = (call[:-2] - 2*call[1:-1] + call[2:])/2.5**2
x = np.linspace(65, 130, 300)
plt.figure(figsize=(6, 3.7))
plt.plot(x, 100*law(x)[1], color="C1", label="out of the fitted smile")
plt.plot(strike[1:-1], 100*fly, "o", color="C0", label="raw butterflies")
plt.xlabel("the fund in three months, dollars")
plt.ylabel("priced chance of a dollar, %")
plt.legend()
```

The curve passes well inside every quote and gives 12.3 % below 90, which is the truth. In the middle the dots miss it by up to a sixth. At the edges they miss by a third, or by all of it.

Now change −0.999 to −0.5 in the bounds and run it again. The fit is as good, and the four chances move by 0.2 points at most. Yet the five numbers behind them are quite different. So trust the curve where there are quotes, and tell no story about $\rho$ or $m$.

```python check
got = [round(100*float(law(K)[0]), 1) for K in (80, 85, 90, 95)]
assert got == [2.1, 5.3, 12.3, 26.1], got
assert abs(miss(fit)).max() < 0.5 and fit[2] < -0.99
at = strike[1:-1]
off = abs(100*fly - 100*law(at)[1])/(100*law(at)[1])
assert off[0] > 0.9 and off[3:-2].max() < 0.2 and off[-1] < 0.35
c = np.polyfit(k, v, 2, w=1/width)
assert (abs(np.polyval(c, k) - v) <= width/2).all()
x = np.log(0.65)
vv, v1 = np.polyval(c, x), np.polyval(np.polyder(c), x)
d2 = -x/vv - vv/2
para = ndtr(-d2) + np.exp(-d2**2/2)/np.sqrt(2*np.pi)*v1
assert round(100*float(law(65.0)[0]), 2) == 0.08 and round(100*para, 2) == 0.13
from math import exp, factorial
def truth(K):
    t = 0
    for n in range(14):
        G = 100*exp((1 - exp(-0.0982))*T + n*-0.0982)
        s = np.sqrt(0.14**2*T + n*0.06**2)
        t += exp(-T)*T**n/factorial(n)*ndtr(s/2 - np.log(G/K)/s)
    return round(100*t, 2)
told = [0.06, 2.15, 5.44, 12.34, 26.15]
assert [truth(K) for K in (65, 80, 85, 90, 95)] == told
soft = least_squares(miss, [0.004, 0.05, -0.5, 0, 0.1],
                     bounds=([0, 0, -0.5, -1, 0.01], [1, 1, 0.999, 1, 1]),
                     x_scale=[0.01, 0.1, 0.5, 0.1, 0.1]).x
assert abs(miss(soft)).max() < 0.3
fit, hard = soft, got
new = [100*float(law(K)[0]) for K in (80, 85, 90, 95)]
assert max(abs(a - b) for a, b in zip(new, hard)) < 0.25
```

=== read | implied-density-arbitrage | A curve that promises less than nothing
skills: implied.smile-arbitrage
minutes: 11
level: advanced
figure: implied/wiggle

Draw a smooth curve through the fifteen middles of the last stage, exactly through each one. A cubic spline does it. The curve stays inside every quote, it has no corner, and it looks better than SVI.

Now buy a butterfly from it: strikes at 81.75, 82.50 and 83.25. It pays up to 75 cents and never costs you anything later. The curve sells it for −0.3 cents. It pays you to take the ticket.

No market would do that. The quotes did not do it either. The curve wiggled between them, and a wiggle in the volatility is a dent in the distribution.

::: statement When a smile leaves no free money
For one expiry let $w(k) = \sigma^2T$ be the total variance at $k = \log(K/F)$, twice differentiable. The density of $\log(S_T/F)$ in the prices is

$$ {#eq:g}
\begin{aligned}
p(k) &= \frac{g(k)}{\sqrt{w(k)}}\;\phi(d_2), \\
g &= \Big(1 - \frac{k\,w'}{2w}\Big)^2 - \frac{(w')^2}{4}\Big(\frac1w + \frac14\Big) + \frac{w''}{2}.
\end{aligned}
$$

1. **Butterflies.** There is no free money within one expiry exactly when $g(k) \ge 0$ everywhere and calls with ever higher strikes become worthless.
2. **Wings.** So $w(k)$ must stay below $2\abs{k}$ far out. On the left this takes for granted that a total loss has a chance below one half.
3. **Calendar.** Let dividends be in proportion to the price, and measure each expiry against its own forward. Then $w$ may fall at no $k$ as the expiry grows.
:::

::: proof Three short arguments
**The density.** With $v = \sqrt w$ the first lesson gave $Q(S_T > K) = \Phi(d_2) - \phi(d_2)v'$. Minus its derivative in $k$ is the density. Since $\phi'(d_2) = -d_2\phi(d_2)$,

$$
p = \phi(d_2)\,\big[-d_2'\,(1 + d_2v') + v''\big].
$$

Put in $d_2 = -k/v - v/2$ and multiply out. The bracket is $\frac1v\big[(1 - kv'/v)^2 - (vv')^2/4\big] + v''$. With $v'/v = w'/2w$, $vv' = w'/2$ and $vv'' = w''/2 - (w')^2/4w$ this is $g/v$.

Suppose $p \ge 0$ and far calls are worthless. Then every price is an average under an honest law, and no package is sure to pay more than it costs. If $g < 0$ somewhere, the butterflies there cost less than zero.

**The wings.** Suppose $w \ge 2k$ at strikes as far out as you like. A price rises with $w$, so the call costs at least what it would at $w = 2k$. There $d_1 = 0$, and the price is $F\,\Phi(0) - K\,\Phi(-\sqrt{2k})$, whose second part fades as $k$ grows. So calls would cost nearly half a share however high the strike, and they have to become worthless. For puts far below, the same step says that they cost nearly half their strike. That is an even chance of losing everything, which point 2 has ruled out.

**The calendar.** Let $M_1$ and $M_2$ be the prices at the two expiries, each over its own forward. Seen from the first, the average of $M_2$ is $M_1$. A convex payment is worth more on average the more it spreads: $\E_Q[(M_2 - e^k)^+] \ge \E_Q[(M_1 - e^k)^+]$. In units of the forward, a price depends on $w$ alone and rises with it. So $w_2 \ge w_1$ at the same $k$. If it fell, you would sell the first option and buy the second.
:::

Roger Lee found the exact form of the condition on the wings. The steepest a wing may run is tied to how many moments the distribution has [@lee2004].

::: example Reading a term structure
One month out, the put at 80 has a volatility of 30.1 %. Three months out it has 22.8 %. The volatility falls with the expiry, and nothing is wrong. Total variance is 0.301²/12 = 0.0076 for the first and 0.228²/4 = 0.0130 for the second. It rises. The second volatility could go down to 30.1/√3 = 17.4 % before anybody earned money for nothing.
:::

## How to stay out of trouble

SVI bends one way only. Its $w''$ is positive everywhere, so it cannot wiggle between quotes. It can still go wrong. In the wings its steepest slope is $b\,(1 + \abs{\rho})$, and that must not exceed 2. Closer in, the bend can be too sharp.

Gatheral and Jacquier found a family inside SVI in which nothing can go wrong. It has three numbers for an expiry: the total variance at the money $\theta$, the tilt $\rho$, and a curvature $\varphi$.

$$
w(k) = \frac\theta2\Big(1 + \rho\varphi k + \sqrt{(\varphi k + \rho)^2 + 1 - \rho^2}\Big)
$$

It has no negative chance if $\theta\varphi\,(1 + \abs\rho) < 4$ and $\theta\varphi^2(1 + \abs\rho) \le 4$ [@gatheral2014]. Fengler keeps the spline and adds the conditions as constraints [@fengler2009].

::: pitfall Inside every quote, and still wrong
Fits are judged by how close they pass to the quotes, and the spline wins that contest with an error of zero. The dent shows only when the curve is used. It enters the price of a claim that pays between 81 and 83, and every hedge taken from the curve.
:::

::: practice Three lines after every fit
- Compute $g$ on a fine grid from the lowest to the highest strike, and some way beyond. Print its lowest value and where it stands.
- Compute $w$ of neighbouring expiries at the same $k$ and check that none falls.
- If a test fails, change the curve, not the test. Never clip a negative density at zero: the law then no longer adds up, and its mean is no longer the forward.
:::

```python check
import numpy as np
from scipy.interpolate import CubicSpline
from scipy.special import ndtr
strike = np.arange(80, 116, 2.5)
vol = np.array([22.92, 22.33, 20.93, 20.70, 19.89, 19.12, 18.44, 17.82,
                17.30, 16.74, 16.53, 16.17, 16.20, 15.79, 15.67])/100
curve = CubicSpline(np.log(strike/100), vol**2/4, bc_type="natural")
def call(K):
    v = np.sqrt(curve(np.log(K/100)))
    d = np.log(100/K)/v + v/2
    return 100*ndtr(d) - K*ndtr(d - v)
fly = call(81.75) - 2*call(82.5) + call(83.25)
assert round(100*fly, 1) == -0.3, fly
bell = lambda x: np.exp(-x*x/2)/np.sqrt(2*np.pi)
def g(w, w1, w2, k):
    return (1 - k*w1/(2*w))**2 - w1**2/4*(1/w + 1/4) + w2/2
k = np.linspace(-0.2, 0.12, 9)
w = curve(k)
d2 = -k/np.sqrt(w) - np.sqrt(w)/2
p = g(w, curve(k, 1), curve(k, 2), k)*bell(d2)/np.sqrt(w)
h, K = 2e-3, 100*np.exp(k)
bend = (call(K - h) - 2*call(K) + call(K + h))/h**2
assert np.allclose(p, bend*K, atol=2e-3), (p, bend*K)
assert round(0.301**2/12, 4) == 0.0076 and round(0.228**2/4, 4) == 0.013
assert round(30.1/3**0.5, 1) == 17.4
far = np.array([5.0, 10.0, 20.0])
cost = ndtr(0) - np.exp(far)*ndtr(-np.sqrt(2*far))
assert (cost > 0.35).all() and (np.diff(cost) > 0).all()
rng, x = np.random.default_rng(1), np.linspace(-4, 4, 4001)
for _ in range(300):
    rho, th = rng.uniform(-0.95, 0.95), np.exp(rng.uniform(-6, 0.5))
    top = min(3.99/th, 2/np.sqrt(th))/(1 + abs(rho))**0.5
    f = min(rng.uniform(0.3, 1)*top, 3.99/th/(1 + abs(rho)))
    root = np.sqrt((f*x + rho)**2 + 1 - rho**2)
    w = th/2*(1 + rho*f*x + root)
    w1 = th/2*f*(rho + (f*x + rho)/root)
    w2 = th/2*f*f*(1 - rho**2)/root**3
    assert g(w, w1, w2, x).min() > -1e-9
```

=== codechallenge | implied-density-audit | Catch the negative chance
skills: implied.smile-arbitrage
minutes: 14
level: advanced

Here is the beautiful curve: a cubic spline through the total variances of fifteen strikes of Forest, three months out. Audit it. Write `g` from the lesson, given the curve and its first two derivatives at `k`. Then compute the `density` of the log price, and `bad`, the strikes at which it is negative.

```python starter
import numpy as np
from scipy.interpolate import CubicSpline

strike = np.arange(80, 116, 2.5)
vol = np.array([22.92, 22.33, 20.93, 20.70, 19.89, 19.12, 18.44, 17.82,
                17.30, 16.74, 16.53, 16.17, 16.20, 15.79, 15.67])/100
curve = CubicSpline(np.log(strike/100), vol**2*0.25, bc_type="natural")

k = np.linspace(np.log(0.8), np.log(1.15), 1500)
w, w1, w2 = curve(k), curve(k, 1), curve(k, 2)

g = ...
d2 = ...
density = ...
bad = ...        # the strikes, in dollars
```

```python tests
right = (1 - k*w1/(2*w))**2 - w1**2/4*(1/w + 1/4) + w2/2
assert np.shape(g) == k.shape, "one value of g for each k"
assert np.allclose(g, right), "g: square, minus the slope term, plus w''/2"
z = -k/np.sqrt(w) - np.sqrt(w)/2
assert np.allclose(d2, z), "d2 is -k over the root of w, less half of it"
p = right*np.exp(-z*z/2)/np.sqrt(2*np.pi)/np.sqrt(w)
assert np.allclose(density, p), "the density is g phi(d2) over root w"
assert np.allclose(bad, 100*np.exp(k[p < 0])), "strikes: 100 exp(k)"
low, high = bad[bad < 85], bad[bad > 85]
print(f"negative: {low.min():.1f} to {low.max():.1f}, "
      f"{high.min():.1f} to {high.max():.1f}")
print("Every quote was met to the last digit.")
```

```python solution
import numpy as np
from scipy.interpolate import CubicSpline

strike = np.arange(80, 116, 2.5)
vol = np.array([22.92, 22.33, 20.93, 20.70, 19.89, 19.12, 18.44, 17.82,
                17.30, 16.74, 16.53, 16.17, 16.20, 15.79, 15.67])/100
curve = CubicSpline(np.log(strike/100), vol**2*0.25, bc_type="natural")

k = np.linspace(np.log(0.8), np.log(1.15), 1500)
w, w1, w2 = curve(k), curve(k, 1), curve(k, 2)

g = (1 - k*w1/(2*w))**2 - w1**2/4*(1/w + 1/4) + w2/2
d2 = -k/np.sqrt(w) - np.sqrt(w)/2
density = g*np.exp(-d2**2/2)/np.sqrt(2*np.pi)/np.sqrt(w)
bad = 100*np.exp(k[density < 0])
```

hint: Copy `g` term by term. `w1` is the slope of the curve and `w2` its bend.
hint: The density is `g` times the bell at `d2`, over the root of `w`.
hint: The strike that belongs to `k` is `100*np.exp(k)`. Pick those where the density is below zero.
success: The wiggles sit where a cent of error in a quote bent the curve. The eye does not see them and the audit does.

=== read | implied-density-moments | Skewness lives where nobody trades
skills: implied.density
minutes: 9
level: advanced

How skewed is the law in the prices of Forest? The full answer for three months is −0.69. Here is the same number, computed from the strikes that happen to be quoted.

| Strikes used | Volatility | Skewness |
|---|---|---|
| all | 18.2 % | −0.69 |
| 80 to 115 | 18.0 % | −0.58 |
| 85 to 110 | 17.4 % | −0.52 |
| 90 to 110 | 16.6 % | −0.20 |

The volatility is robust. It loses a tenth of itself. The skewness loses almost three quarters, and not one price in the market has changed.

To see why, you need the one formula that this course uses more than any other: **every payoff is a bundle of options.**

::: statement Any payoff, out of options
Let $f$ be twice differentiable on $(0, \infty)$. For every $S > 0$

$$ {#eq:span}
\begin{aligned}
f(S) = f(F) + f'(F)(S - F) &+ \int_0^F f''(K)\,(K - S)^+\,dK \\
&+ \int_F^\infty f''(K)\,(S - K)^+\,dK .
\end{aligned}
$$

Let $O(K)$ be the price, paid at expiry, of the option out of the money at $K$. If the integral exists,

$$ {#eq:price}
\E_Q[f(S_T)] = f(F) + \int_0^\infty f''(K)\,O(K)\,dK .
$$

For the log return $R = \log(S_T/F)$ this gives

| Average under $Q$ of | Holding of the option at $K$, with $k = \log(K/F)$ |
|---|---|
| $R$ | $-1/K^2$ |
| $R^2$ | $(2 - 2k)/K^2$ |
| $R^3$ | $(6k - 3k^2)/K^2$ |
:::

::: proof Taylor's theorem and two derivatives
For $S > F$ Taylor's theorem with its remainder says $f(S) = f(F) + f'(F)(S-F) + \int_F^S f''(K)(S-K)\,dK$. The integrand is $f''(K)(S-K)^+$, so the upper end can be moved to infinity. For $S < F$ the same theorem gives the integral over puts, and the integral over calls is zero.

Take averages under $Q$. The forward is a fair price, so $\E_Q[S_T - F] = 0$, and the averages of the brackets are prices of options.

For $f = R$ the second derivative is $-1/S^2$. For $f = R^2$ the first is $2R/S$ and the second $(2 - 2R)/S^2$. For $f = R^3$ they are $3R^2/S$ and $(6R - 3R^2)/S^2$.
:::

Bakshi, Kapadia and Madan take the holdings for the square, the cube and the fourth power. With them they read variance, skewness and kurtosis from prices, and no model stands in between [@bakshi2003stock]. The general formula is in Carr and Madan [@carr2001]. In [module 3](/lab/option-implied-information/#implied-premium-variance) the first row becomes the price of variance.

Now look at the last row. Close to the forward $k$ is small, and so is the holding. Below it the holding is negative and above it positive, and the two sides pull against each other. What decides is far out.

| Strikes | Share of the average of $R^2$ | Share of the average of $R^3$ |
|---|---|---|
| below 85 | 6 % | 46 % |
| below 90 | 14 % | 85 % |
| above 110 | 3 % | −15 % |

An option at 85 costs 28 cents, and those below cost less. If nobody bids for them tonight, almost half of the third moment is missing from the sum. If the far calls are missing too, the two gaps partly cancel, as in the third row of the first table. The formula notices neither.

::: pitfall A skew that follows the quotes
Compare the skewness of two shares and you may be comparing how many strikes each has. Compare it before and after a crash, and new low strikes have been listed in between. Part of the difference then belongs to the list of strikes, and the number does not say how large that part is.
:::

::: practice Three honest ways
- Cut every chain at the same distance, for instance at two spreads either side. Then call the result what it is: the skewness between those two places.
- Or fit a smile, extend it beyond the last quote, and report the answer with two different extensions.
- Or ask less of the edges: take the volatility of a put less that of a call, equally far from the forward.
:::

What has been found with it? The laws of single shares are far less skewed to the left than that of the index [@bakshi2003stock]. Among shares, those that move more with the market have more of it [@dennis2002].

```python check
import numpy as np
from math import exp, factorial
from scipy.special import ndtr
T, lift = 0.25, 1 - exp(-0.10 + 0.06**2/2)
def O(K):
    c = 0
    for n in range(14):
        F = 100*exp(lift*T + n*(-0.10 + 0.06**2/2))
        s = np.sqrt(0.14**2*T + n*0.06**2)
        d = np.log(F/K)/s + s/2
        c = c + exp(-T)*T**n/factorial(n)*(F*ndtr(d) - K*ndtr(d - s))
    return np.where(K < 100, c - 100 + K, c)
def moments(lo, hi, h=0.01):
    K = np.arange(lo + h/2, hi, h)
    k, o = np.log(K/100), O(K)/K**2*h
    m1, m2 = -o.sum(), ((2 - 2*k)*o).sum()
    m3 = ((6*k - 3*k*k)*o).sum()
    var = m2 - m1**2
    return round(100*(var/T)**0.5, 1), round(
        (m3 - 3*m1*m2 + 2*m1**3)/var**1.5, 2)
told = {(20, 300): (18.2, -0.69), (80, 115): (18.0, -0.58),
        (85, 110): (17.4, -0.52), (90, 110): (16.6, -0.20)}
for cut, answer in told.items():
    assert moments(*cut) == answer, (cut, moments(*cut))
def raw(lo, hi, h=0.01):
    K = np.arange(lo + h/2, hi, h)
    k, o = np.log(K/100), O(K)/K**2*h
    return np.array([((2 - 2*k)*o).sum(), ((6*k - 3*k*k)*o).sum()])
whole = raw(20, 300)
assert list(np.round(100*raw(20, 85)/whole)) == [6, 46]
assert list(np.round(100*raw(20, 90)/whole)) == [14, 85]
assert list(np.round(100*raw(110, 300)/whole)) == [3, -15]
assert round(float(O(np.array(85.0))), 2) == 0.28
from scipy.optimize import brentq
def vol(K):
    price = float(O(np.array(float(K))))
    def off(v):
        d = np.log(100/K)/v + v/2
        c = 100*ndtr(d) - K*ndtr(d - v)
        return (c if K >= 100 else c - 100 + K) - price
    return round(100*brentq(off, 1e-3, 3)/T**0.5, 1)
assert [vol(K) for K in (90, 100, 110)] == [19.9, 17.3, 16.0]
```

=== numeric | implied-density-range | A chance from four prices
skills: implied.density
minutes: 4
level: advanced

Calls on Forest, paid at expiry, cost 15.275 at a strike of 85, 14.335 at 86, 6.626 at 95 and 5.906 at 96. What chance, in per cent, do they give to ending between 85.5 and 95.5?

answer: 22.0
tol: 0.4
unit: %
hint: A call at 85 less one at 86 pays a dollar above, roughly, 85.5.
hint: Take two chances of ending above, and subtract one from the other.
explain: The pairs cost 0.940 and 0.720. The fund is priced at 94.0 % to end above 85.5 and at 72.0 % to end above 95.5, which leaves 22.0 %.

```python check
import numpy as np
from math import exp, factorial
from scipy.special import ndtr
def call(K, T=0.25):
    c, lift = 0, 1 - exp(-0.10 + 0.06**2/2)
    for n in range(14):
        F = 100*exp(lift*T + n*(-0.10 + 0.06**2/2))
        s = np.sqrt(0.14**2*T + n*0.06**2)
        d = np.log(F/K)/s + s/2
        c += exp(-T)*T**n/factorial(n)*(F*ndtr(d) - K*ndtr(d - s))
    return round(c, 3)
assert [call(K) for K in (85, 86, 95, 96)] == [15.275, 14.335, 6.626, 5.906]
answer = 100*((15.275 - 14.335) - (6.626 - 5.906))
```

=== quiz | implied-density-screen | The number beside the strike
skills: implied.density
minutes: 3
level: advanced

A trading screen shows "probability below 90: 15.6 %", computed from the volatility at 90. Volatility falls steadily as the strike rises. How does the chance in the prices compare?

- [x] Lower, once the slope of the smile is counted. :: Here it takes off 3.3 points.
- [ ] The same, as the volatility at 90 comes from that price. :: One price says nothing about a slope, and the chance is a slope.
- [ ] Higher, as low strikes have more volatility. :: Their higher volatility is why the option at 90 costs what it does. The correction goes the other way.
- [ ] Higher or lower, depending on the true drift of the fund. :: The chance in the prices knows no true drift.
hint: The chance is a slope in the strike, and the volatility changes along it.
explain: The screen holds the volatility fixed while the strike moves. In a sloping smile it does not stay fixed.

=== truefalse | implied-density-calendar | Dearer for a shorter life
skills: implied.smile-arbitrage
minutes: 2
level: advanced

The one-month volatility at a strike is 40 % and the three-month volatility 26 %, both with the same strike over forward. This allows a profit without risk.

answer: false
hint: Compare the squared volatility times the time.
explain: Total variance is 0.0133 after one month and 0.0169 after three. It rises, so nothing is free. The limit for three months is 40/√3 = 23.1 %.

```python check
assert round(0.40**2/12, 4) == 0.0133 and round(0.26**2/4, 4) == 0.0169
assert round(40/3**0.5, 1) == 23.1
```

=== case | implied-density-overnight | The fear that vanished overnight
skills: implied.density, implied.smile-arbitrage
minutes: 7
level: advanced

A risk report on Forest prints the skewness of the law in the three-month prices every evening. On Tuesday two thirds of it were gone. The author writes: "The market's fear of a crash has faded since Monday."

| | Monday | Tuesday |
|---|---|---|
| Price of the fund | 100.00 | 100.00 |
| Volatility from the strip of options | 18.0 % | 16.6 % |
| Skewness | −0.58 | −0.20 |
| Lowest strike with a bid | 80 | 90 |
| Highest strike with a bid | 115 | 110 |
| Volatility at 90, 100, 110 | 19.9, 17.3, 16.0 | 19.9, 17.3, 16.0 |

step: What do you check first?
- [ ] Whether the difference between −0.58 and −0.20 is significant. :: These are not averages over draws. The question is what each was computed from.
- [ ] Whether there was news on Tuesday morning. :: News would move the volatilities, and all three stood still.
- [ ] The interest rate on both days. :: It enters through the forward, and the forward did not move.
- [x] The strikes that went into each number. :: Fewer strikes were quoted on Tuesday, at both ends.
explain: A sum over options changes when its terms change. Look at the terms before you look for a story.

step: The volatilities at 90, 100 and 110 did not move. What follows?
- [ ] The market was asleep, so no reading is possible. :: Three unchanged prices are a clear reading.
- [x] No price shows a change of the law. :: Where both evenings have quotes, they agree. The strikes beyond were missing on Tuesday.
- [ ] The formula for the skewness contains an error. :: It did what it does: it summed what it was given.
- [ ] The fear of a crash has moved to shorter expiries. :: Nothing in the table speaks about other expiries.
explain: The difference between the two evenings is made of quotes that only one of them has.

step: What should the report print from now on?
- [ ] The skewness as before, with one more decimal. :: A finer number for a moving target.
- [ ] The average of the last twenty skewness figures. :: An average of numbers that count different strikes hides the fault and keeps it.
- [x] Volatilities and skewness over one fixed range of strikes. :: Both compare like with like.
- [ ] Nothing, as option prices are too noisy for a third moment. :: Between fixed strikes it can be measured. Only the claim about the far tail must go.
explain: Fix the range first and then measure. And write under the table what lies outside it.
