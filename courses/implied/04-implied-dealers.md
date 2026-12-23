---
course: implied
module: implied-dealers
title: 4 · Who holds the other side
summary: What dealers do all day with options they never wanted, what their trades do to the price, and why nobody can read their position from the record.
---

=== read | implied-dealers-hedge | The seller who has no view
skills: implied.dealer-hedging
minutes: 9
level: advanced

For every option that somebody owns, somebody owes one. [Module 3](/lab/option-implied-information/#implied-premium-idea) asked what the owner pays for. Now sit on the other side for a month.

You are a dealer. You have just sold a call on SYA101, strike 100, one month to live. You got 1.90 for it, which is a volatility of 16.5 %. (All payments are made at expiry, as before, so no interest enters.) You have no opinion about the fund and do not want one. You want the few cents between the bid and the ask, and must get rid of the rest.

A call moves with the fund. For a small move its price changes by a fraction $\Delta$ of that move, its **delta**, and tonight that is 0.51. So you buy 0.51 units of the fund. If it rises by ten cents, the call you owe costs 5.1 cents more, and your units have earned 5.1 cents. You are out of the game.

Out of it for a moment. The fund has moved, $\Delta$ has moved with it, and you must trade again. You do so every evening. Are you safe then?

::: statement What a hedged seller has really sold
An option is sold at the volatility $\sigma$ and hedged once a day at that volatility. Let $\Gamma_t$ be its **gamma**, the second derivative of its price in the fund. Let $S_t$ be the price of the fund and $r_t$ its return on day $t$. Up to terms of third order the seller's result is

$$ {#eq:book}
\sum_t \tfrac12\,\Gamma_t S_t^2\,\big(\sigma^2 dt - r_t^2\big),
$$

where $dt$ is one day as a part of a year.
:::

In words: every day you earn what the passing of time takes off the option you owe, and pay for the square of the move. Traders call that income **theta**. Whether the fund went up or down has vanished. So has the drift of 7 % a year. You believed you were selling a call, and you have sold variance.

::: proof One day, by Taylor
Let $c(S, \tau)$ be Black's price at the volatility $\sigma$ with time $\tau$ left. Over one day the fund moves by $dS$, and

$$
\begin{aligned}
c(S + dS,\ \tau - dt) &- c(S, \tau) \\
&\approx \Delta\,dS + \tfrac12\Gamma\,dS^2 - \frac{\partial c}{\partial\tau}\,dt .
\end{aligned}
$$

Time enters the formula through $v = \sigma\sqrt\tau$ alone. The slope in $v$ is $S\phi(d_1)$, and $\Gamma = \phi(d_1)/(Sv)$. Hence

$$
\frac{\partial c}{\partial\tau} = S\phi(d_1)\,\frac{\sigma}{2\sqrt\tau} = \tfrac12\,\sigma^2 S^2\,\Gamma .
$$

The seller loses this change and earns $\Delta\,dS$ on the hedge. What remains is $\tfrac12\Gamma S^2(\sigma^2dt - r^2)$ with $r = dS/S$. At expiry the price of the option is its payment, so the days add up to the whole result.
:::

::: example One day of the call
On the first day $\tfrac12\Gamma S^2$ is 419 dollars. If nothing happens, you earn 4.5 cents. If the fund moves by 2 %, up or down, you lose 12.2 cents. The two balance at a move of $16.5/\sqrt{252} = 1.04\,\%$. More or less than that is the only question you have for each day.
:::

::: pitfall A hedge against small moves
Formula [eq:book] comes from Taylor, and Taylor needs small steps. Let the fund fall by 9 % in one night. Whoever sold the put at 90 loses nearly twice what the formula says. And between the price of the evening and that of the morning there was no moment at which to trade.
:::

::: practice Divide by sixteen
The root of 252 is 15.9. A volatility over 16 is therefore the daily move at which you neither gain nor lose. Whoever sells at 32 % is paid for days of two per cent. A move that you can remember having seen is easier to judge than a number a year.
:::

::: aside The formula behind the formula
This is how Black and Scholes found their price. If the hedge is perfect, the hedged position is safe, and a safe position can earn no more than interest [@black1973]. With one volatility and small steps, both conditions hold. What follows is about the days on which they do not.
:::

```python check
import numpy as np
from scipy.special import ndtr
def black(S, tau, s=0.165, K=100):
    v = s*np.sqrt(tau)
    d = np.log(S/K)/v + v/2
    return S*ndtr(d) - K*ndtr(d - v)
T, dt = 1/12, 1/252
assert round(black(100, T), 2) == 1.90
v = 0.165*T**0.5
delta, gamma = ndtr(v/2), np.exp(-v*v/8)/np.sqrt(2*np.pi)/(100*v)
half = gamma*100**2/2
assert round(delta, 2) == 0.51 and round(half) == 419
day = lambda r: 100*half*(0.165**2*dt - r*r)
assert round(day(0), 1) == 4.5 and round(day(0.02), 1) == -12.2
assert round(16.5/252**0.5, 2) == 1.04 and round(252**0.5, 1) == 15.9
assert round(black(100.1, T) - black(100, T), 3) == 0.051 == round(delta/10, 3)
for r in (0.0, 0.02, -0.02):
    true = -(black(100*(1 + r), T - dt) - black(100, T) - delta*100*r)
    assert abs(100*true - day(r)) < 1.0, (r, 100*true, day(r))
put = lambda S, tau: black(S, tau, 0.24, 90) - S + 90
v = 0.24*T**0.5
d = np.log(100/90)/v + v/2
half = np.exp(-d*d/2)/np.sqrt(2*np.pi)/(100*v)*100**2/2
true = -(put(91, T - dt) - put(100, T) - 9*ndtr(-d))
said = half*(0.24**2*dt - 0.09**2)
assert 1.8 < true/said < 1.9, (true, said)
```

=== code | implied-dealers-month | Four hundred months without an opinion
skills: implied.dealer-hedging
minutes: 9
level: advanced

You sell the one-month call for 1.90, month after month, in the market as it truly is. Quiet days have a spread of 14 % a year, and a fall comes once in four years. Twenty thousand months give the numbers, and the first 400 give the picture. The line is [formula 1 of the lesson before](/lab/option-implied-information/#implied-dealers-hedge) for an option at the money.

Before you run it, guess in how many months of a hundred you gain, and where in the picture the worst month stands.

```python
import numpy as np
import matplotlib.pyplot as plt
from scipy.special import ndtr

rng = np.random.default_rng(2)
months, days, dt, sold = 20000, 21, 1/252, 0.165
size = (months, days)
# one fall in four years
falls = rng.poisson(0.25*dt, size)
r = (0.0935 - 0.14**2/2)*dt + 0.14*np.sqrt(dt)*rng.normal(size=size)
r = r - 0.10*falls + 0.06*np.sqrt(falls)*rng.normal(size=size)
S = 100*np.exp(np.c_[np.zeros(months), r.cumsum(axis=1)])

hedge = np.zeros(months)
for day in range(days):
    v = sold*np.sqrt((days - day)*dt)
    delta = ndtr(np.log(S[:, day]/100)/v + v/2)
    hedge += delta*(S[:, day + 1] - S[:, day])

alone = 1.90 - np.maximum(S[:, -1] - 100, 0)
both = alone + hedge
print("          mean  spread  months with a gain")
for name, x in (("no hedge", alone), ("hedged", both)):
    print(f"{name:8}{x.mean():6.2f}{x.std():8.2f}{(x > 0).mean():9.0%}")
fell = falls.sum(axis=1) > 0
print(f"hedged, in months with a fall {both[fell].mean():.2f}")

moved = 100*np.sqrt((r**2).mean(axis=1)/dt)
x = np.linspace(8, 50, 100)
plt.figure(figsize=(6, 3.7))
plt.axhline(0, color="C3", lw=0.8)
plt.plot(x, 11.5*(sold**2 - (x/100)**2)/(2*sold), color="C1")
plt.plot(moved[:400], both[:400], "o", color="C0", ms=3)
plt.xlabel("how much the fund moved that month, % a year")
plt.ylabel("result of the seller, dollars")
```

Without a hedge each month is a bet: an average of −0.10 and a spread of 2.70. With it the spread falls to 0.75, and 82 months in a hundred end with a gain. The dots lie along a line that crosses zero at 16.5 %, the volatility you sold. You gain when the fund moves less than that, whichever way it goes.

Now the lower right. Nine of the 400 months held a fall, and such months cost 3.28 on average. No hedge once a day helps there. The mean of all months is still positive, 0.21. That is the premium of [module 3](/lab/option-implied-information/#implied-premium-record), seen from the side that receives it.

```python check
assert [round(float(v), 2) for v in (alone.mean(), alone.std())] == [-0.10, 2.70]
assert [round(float(v), 2) for v in (both.mean(), both.std())] == [0.21, 0.75]
assert round(100*(both > 0).mean()) == 82
assert round(float(both[fell].mean()), 2) == -3.28 and fell[:400].sum() == 9
low, high = both[(moved < 15) & ~fell], both[(moved > 18) & ~fell]
assert low.mean() > 0.2 and high.mean() < -0.2
```

=== read | implied-dealers-demand | What cannot be hedged has a price
skills: implied.dealer-hedging
minutes: 9
level: advanced

If every option could be hedged to the last cent, it would cost what its hedge costs. It would not matter who wants it, or how badly.

The picture you have just seen says otherwise. After the hedge a spread of 0.75 remains, and five sixths of its variance come from months with a fall. For the put at 90 it is worse. There the daily hedge takes away only an eighth of the spread. Somebody has to carry the rest. Such people can be found, and they want to be paid.

::: statement Demand moves what cannot be hedged
Let $u_i$ be the part of the result of option $i$ that is left after the best hedge, and $\Sigma_{ij} = \Cov(u_i, u_j)$. Customers hold $d_j$ of option $j$, all bought from dealers. The dealers weigh the mean of their result against $\gamma/2$ times its variance. Then they are content at the prices

$$ {#eq:demand}
p_i = p_i^0 + \gamma \sum_j \Sigma_{ij}\,d_j ,
$$

where $p_i^0$ is the price at which they would hold nothing.
:::

An order raises the price of its own option by the variance of what cannot be hedged. It raises every other option by the covariance. An option with a perfect hedge is not moved at all.

::: proof One choice
For each option $i$ that they sell above $p_i^0$, the dealers earn $p_i - p_i^0$ on average. Selling $d$ gives them $d'(p - p^0)$ and leaves them with the variance $d'\Sigma d$. They maximise $d'(p - p^0) - \frac\gamma2\,d'\Sigma d$. The derivative is zero at $p - p^0 = \gamma\Sigma d$. If the customers are to get $d$, the prices must make $d$ the dealers' best choice.
:::

Gârleanu, Pedersen and Poteshman derive the same two sentences for dealers who trade over many periods [@garleanu2009]. The version above has one period, and it fits on a napkin.

::: example A hunger for puts tilts the smile
Hedge six options on SYA101 every day for a month, as in the last stage, and measure the covariances of what is left. Then let customers buy puts at 90 until the volatility there stands one point higher. The same orders move the others as well.

| Strike | 85 | 90 | 95 | 100 | 105 | 110 |
|---|---|---|---|---|---|---|
| Rise in volatility, points | 1.02 | 1.00 | 0.65 | 0.26 | 0.10 | 0.04 |

The left side of the smile goes up and the right side hardly moves. What ties 85, 90 and 95 together is the fall, which no hedge survives. Nobody asked for the put at 85, and it got dearer all the same.
:::

So the fear in the prices has an address. Gârleanu, Pedersen and Poteshman could see in their data who held what. End users were net long options on the index, above all puts far out of the money. The authors use this to explain part of why these puts are dear and why the smile leans [@garleanu2009].

Bollen and Whaley follow the orders of the public. Changes in implied volatility go with its net buying: in the index mainly with the demand for puts, in single shares with the demand for calls [@bollen2004]. And Muravyev splits the price impact of option trades into two parts. The part that comes from the dealers' inventory is larger than the part that comes from information [@muravyev2016].

::: pitfall Dear because wanted, or wanted because dear
After a fall customers buy more puts. After a fall the risk that no hedge removes is larger too. A chart of demand against price shows both at once, like [the price of copper and the copper sold](/lab/instrumental-variables-2sls/#iv2sls-why-ols-fails-01). To measure what demand does, you need orders that came for another reason.
:::

::: practice Read a dear option in this order
- What is left after the hedge? With a month to live, less than a third of the spread at the money, and nearly all of it at a put far out.
- Who wants it, and at any price? Insurers and pension funds with rules do.
- What moved at the neighbouring strikes? Demand for one strike shows at the others in a fixed pattern. A single strike that jumps alone points to a stale quote.
:::

```python check
import numpy as np
from scipy.special import ndtr
rng = np.random.default_rng(5)
n, days, dt = 60000, 21, 1/252
falls = rng.poisson(0.25*dt, (n, days))
r = (0.0935 - 0.14**2/2)*dt + 0.14*np.sqrt(dt)*rng.normal(size=(n, days))
r += -0.10*falls + 0.06*np.sqrt(falls)*rng.normal(size=(n, days))
S = 100*np.exp(np.c_[np.zeros(n), r.cumsum(axis=1)])
strikes = np.array([85, 90, 95, 100, 105, 110.0])
vols = np.array([27.6, 24.0, 19.4, 16.5, 15.4, 15.0])/100
left, vega, bare = [], [], []
for K, s in zip(strikes, vols):
    out = np.maximum(S[:, -1] - K, 0)
    bare.append(np.std(out if K >= 100 else np.maximum(K - S[:, -1], 0)))
    for t in range(days):
        v = s*np.sqrt((days - t)*dt)
        d = ndtr(np.log(S[:, t]/K)/v + v/2)
        out = out - d*(S[:, t + 1] - S[:, t])
    left.append(out)
    v = s*np.sqrt(1/12)
    vega.append(np.exp(-(np.log(100/K)/v + v/2)**2/2)/np.sqrt(2*np.pi))
C = np.cov(np.array(left))
rise = C[1]/np.array(vega)
rise = rise/rise[1]
assert abs(rise - np.array([1.02, 1, 0.65, 0.26, 0.1, 0.04])).max() < 0.05, rise
fell = falls.sum(axis=1) > 0
share = 1 - np.var(left[3][~fell])*(~fell).mean()/np.var(left[3])
assert abs(share - 5/6) < 0.03, share
part = [np.std(left[i])/bare[i] for i in (1, 3)]
assert abs(part[0] - 7/8) < 0.02 and 0.26 < part[1] < 0.32, part
```

=== read | implied-dealers-gamma | Leaning and chasing
skills: implied.dealer-hedging
minutes: 11
level: advanced
figure: implied/strike

Dealers trade every evening because the price has moved. What do their trades do to the price? Take dealers who have *bought* calls. Their hedge is a short position in the fund. The fund rises, $\Delta$ rises with it, and they have to be short a little more: they sell. The fund falls, and they buy. They lean against every move, without meaning to.

Take dealers who have *sold* them. The fund rises, and they must buy more of it. It falls, and they must sell. They chase every move.

With puts the hedge starts on the other side, and the trades are the same. Both kinds of dealer act for one reason, which is to have no opinion. The size of their trades is $\Gamma$, shares for each dollar of move. So the first are called long gamma and the second short.

::: statement What hedging does to a price
Hedgers hold options at one strike, whose delta is $\Delta_t(S)$, and keep their hedge complete at every moment. Each share they trade moves the price by the same amount, for good. Let $\kappa$ be the move that their trades would cause if the delta went all the way from 0 to 1. It is positive if they are long the options, and negative if they are short. Let $U_t$ be the change that the news alone would have made since the start. Then

$$ {#eq:push}
S_t + \kappa\,\Delta_t(S_t) = S_0 + \kappa\,\Delta_0(S_0) + U_t .
$$

If $1 + \kappa\,\Gamma_t > 0$ at every price, exactly one $S_t$ solves this, and

$$ {#eq:damp}
dS = \frac{dU}{1 + \kappa\,\Gamma}, \qquad f_{S_t}(s) = \big(1 + \kappa\,\Gamma_t(s)\big)\,f_{U_t}(u_s).
$$

Here $dU$ is a sudden piece of news, and $u_s$ is the news that leads to the price $s$.
:::

::: proof Add up the trades
Long options with delta $\Delta$ are hedged with $-\Delta$ shares. When $\Delta$ rises, hedgers sell, and the price gives way by $\kappa$ times the change. So every change of the price is $dS = dU - \kappa\,d\Delta$, where $d\Delta$ is the full change of the delta, from the price and from the time. Summed from the start, this is [eq:push].

At a fixed time the left side is a function $G(S) = S + \kappa\Delta_t(S)$ with slope $1 + \kappa\Gamma_t$. If the slope is positive, $G$ takes every value once. A sudden change of $U$ moves $G$ by the same amount, so $dS = dU/G'$. And $P(S_t \le s) = P(U_t \le u_s)$ with $u_s = G(s) - G_0$. Differentiate in $s$ and the slope of $G$ comes in front.
:::

Look at the two halves of [eq:damp]. The first says that leaning makes every move smaller, and chasing makes it larger. The second says that the price *stays longer* where hedgers are long gamma, and hurries through where they are short. It is one fact seen twice. A walker who slows down in a village is met there more often.

On the last day $\Gamma$ piles up at the strike. A whole stretch of news, $\kappa$ wide, then ends at the same price. That is **pinning**. With short hedgers the same pile breaks the condition of the statement. In the last minutes no price near the strike is at rest any more, and the market has to leap over it.

::: example The last day at a strike of 100
News moves the price by 1.50 dollars a day, and the day starts at the strike. The hedge is made no sharper than it is a quarter of an hour before the close. Without hedgers the price ends within 25 cents of the strike on 13 days in 100. With hedgers long gamma and $\kappa = 1$ it does so on 29 days, and the day's spread is 1.14 instead of 1.50. With hedgers short and $\kappa = -0.7$ it is 2 days in 100, and the spread is 1.79. Hedged to the last minute, the 29 days would be 38, and the short hedgers would find no price at all. The next stage lets you walk through all three.
:::

::: pitfall Gamma does not come with its sign
The size of $\Gamma$ follows from the strikes, the time and the **open interest**, the number of contracts still open. All of that is public. The sign of $\kappa$ depends on who bought from whom, and that is not. The same strike with the same open interest is a magnet in one case and a watershed in the other.
:::

::: practice Ask for the size of the push
Nobody publishes $\kappa$, but its size can be guessed. Suppose the hedgers' options at one strike stand for two million shares, and a purchase of a million moves the price by 10 cents. Then $\kappa$ is 20 cents. On a share that moves by 1.50 a day this turns 13 days in 100 into 16. An effect of that size can be real, and no chart will show it to you.
:::

::: aside What has been found
- On expiration dates the closing prices of shares with options cluster at strikes. Ni, Pearson and Poteshman estimate that the returns of such shares are changed by at least 16.5 basis points (0.165 %) on average. They find evidence for two causes: hedging, and manipulation [@ni2005]. Avellaneda and Lipkin have the model of the pull [@avellaneda2003].
- Futures on the S&P 500 were pulled to the strike when options on the futures expired. They were pushed away just before options on the index did [@golez2012].
- The rebalancing of hedges by market makers changes the volatility of shares and the chance of large moves [@ni2021]. The general theorem is older: hedging programmes that chase raise the volatility of the market [@frey1997].
- In more than 60 futures from 1974 to 2020, the last half hour of the day follows the rest of the day. The authors link it to the hedging of short gamma [@baltussen2021].
- Options that live for a single day are still argued about. One paper finds that they raise volatility [@brogaard2023]. Another finds that they do not carry past volatility on, even when much gamma is open [@dim2024].
:::

```python check
import numpy as np
from scipy.special import ndtr
def price(news, left, push, start, strike=100, spread=1.5, last=1/26):
    wide = lambda s: spread*np.sqrt(np.maximum(s, last))
    hedge = lambda x, s: push*ndtr((x - strike)/wide(s))
    goal = start + hedge(start, 1) + news
    low, high = goal - abs(push), goal + abs(push)
    for _ in range(40):
        mid = (low + high)/2
        up = mid + hedge(mid, left) < goal
        low, high = np.where(up, mid, low), np.where(up, high, mid)
    return (low + high)/2
news = 1.5*np.random.default_rng(1).normal(size=60000)
for push, near, wide in ((0, 13, 1.50), (1, 29, 1.14), (-0.7, 2, 1.79),
                         (0.2, 16, 1.42)):
    end = price(news, 0, push, 100.0)
    assert abs(100*(abs(end - 100) < 0.25).mean() - near) < 0.8, push
    assert abs(end.std() - wide) < 0.012, (push, end.std())
sharp = price(news, 0, 1, 100.0, last=1/390)
assert abs(100*(abs(sharp - 100) < 0.25).mean() - 38) < 1
s = np.linspace(97, 103, 13)
w = 1.5*np.sqrt(1/26)
# at the strike: 1 + push x gamma, a quarter of an hour before and later
slope = lambda left: 1 - 0.7/(1.5*np.sqrt(left))/np.sqrt(2*np.pi)
assert slope(1/26) > 0 > slope(1/78)
G = lambda x: x + 1.0*ndtr((x - 100)/w)
gamma = np.exp(-((s - 100)/w)**2/2)/np.sqrt(2*np.pi)/w
f = np.exp(-((G(s) - 100.5)/1.5)**2/2)/np.sqrt(2*np.pi)/1.5
end = price(news, 0, 1.0, 100.0)
for x, dens in zip(s, (1 + gamma)*f):
    got = (abs(end - x) < 0.05).mean()/0.1
    assert abs(got - dens) < 0.06, (x, got, dens)
```

=== interactive | implied-dealers-dial | The strike that holds the price
skills: implied.dealer-hedging
minutes: 6
level: advanced
param: push | Push of the hedgers, dollars | -0.7 to 1.5 by 0.1 | 1
param: start | Price in the morning, dollars | 99 to 101 by 0.25 | 100.5
param: day | Another day | 1 to 20 by 1 | 18

One trading day, the last in the life of the options at 100. The quiet line is where the news alone would have taken the price. The other line is the same news with hedgers in the market.

Set the push to zero, then raise it slowly, and watch the afternoon. Then go below zero. If you saw only one of the two lines, as everybody does, could you say on which side of zero you are?

```python
import numpy as np
import matplotlib.pyplot as plt
from scipy.special import ndtr

push, start, strike = {{push}}, {{start}}, 100
rng = np.random.default_rng(int({{day}}))
# what the news does in a day, dollars
spread = 1.5

def hedge(price, left):
    # the push of the shares held now; the hedge is not made
    # any sharper in the last quarter of an hour
    wide = spread*np.sqrt(np.maximum(left, 1/26))
    return push*ndtr((price - strike)/wide)

def price(news, left):
    # the one price at which news and hedge agree, by halving
    goal = start + hedge(start, 1) + news
    low, high = goal - abs(push), goal + abs(push)
    for _ in range(40):
        mid = (low + high)/2
        up = mid + hedge(mid, left) < goal
        low, high = np.where(up, mid, low), np.where(up, high, mid)
    return (low + high)/2

minute = np.arange(391)
steps = spread/np.sqrt(390)*rng.normal(size=390)
news = np.r_[0, steps.cumsum()]

plt.figure(figsize=(6, 3.7))
plt.axhline(strike, color="C3", lw=0.8)
plt.plot(minute/60, start + news, color="C3", label="news alone")
plt.plot(minute/60, price(news, 1 - minute/390), color="C0",
         label="with the hedgers")
plt.xlabel("hours since the opening")
plt.ylabel("price, dollars")
plt.legend()

many = spread*np.random.default_rng(1).normal(size=20000)
print("days of 100 that end within 25 cents")
for name, end in (("news alone", start + many),
                  ("with hedgers", price(many, 0))):
    near = (abs(end - strike) < 0.25).mean()
    print(f"of the strike, {name}: {100*near:.0f}")
```

On this day the news carries the price across the strike again and again. After the third hour it strays up to 0.94 dollars from 100. With a push of 1 it strays 0.54 at most. With −0.7 the same news takes it 1.36 away, and in the last five minutes it leaps from 99.33 to 100.50. Strike and open interest are the same in both cases.

From one line alone nobody can say which it was. A calm afternoon may have had hedgers in it, or only calm news.

```python check
left = 1 - minute/390
far = lambda p: round(float(abs(p[181:] - 100).max()), 2)
assert far(start + news) == 0.94 and far(price(news, left)) == 0.54
push = -0.7
p = price(news, left)
assert far(p) == 1.36
assert (round(float(p[-6]), 2), round(float(p[-1]), 2)) == (99.33, 100.50)
```

=== read | implied-dealers-sign | What a print can say
skills: implied.trade-signs
minutes: 11
level: advanced

A call prints at 2.10: a trade at that price appears in the record. The quote a moment earlier was 2.00 to 2.10. Somebody paid the ask.

So far everyone agrees. Then come the four sentences that usually follow. A customer bought it. A dealer sold it. It is a new position. It is a bet on a rise. **None of the four is in the record.**

- The one who paid the ask may be a dealer who closes an old position.
- The one who sold may be a customer whose order had been waiting there.
- The buyer may be taking back a call written in spring.
- Or the shares were sold in the same second. Then the buyer owns a put, and hopes for a fall.

What the print does say is smaller, and still useful: **who was in a hurry.** One side waited with a price, the other came and took it.

::: statement What the record leaves open
Let the record hold every price, quote, size and time, and the open interest $N_i$ of each contract each evening. Let $\Gamma_i$ be the gamma of contract $i$. For every number $G$ with

$$ {#eq:bounds}
\abs{G} \le \sum_i N_i\,\Gamma_i
$$

there is a way to divide the open positions between dealers and customers that fits the whole record and gives the dealers the gamma $G$.
:::

::: proof Change the names
Every open contract has one holder and one writer. Give the dealers a share $x_i$ of the holders and $y_i$ of the writers, both between 0 and 1. Their net position is $N_i(x_i - y_i)$, which can be any number from $-N_i$ to $N_i$. No entry of the record says who the parties are, so no entry changes with $x_i$ and $y_i$. The sum of $N_i(x_i - y_i)\,\Gamma_i$ takes every value between its two ends.
:::

The interval in [eq:bounds] always contains zero. From public data alone, the sign of the dealers' gamma is never known. A sign on a page is therefore an assumption, and the pages that draw it have to say which.

The usual one is: **dealers are long every call and short every put.** It has a story. Many customers write calls on shares they own, and many buy puts as insurance. Part of it has been seen in files that name the parties. End users of index options were net long, above all puts far out of the money [@garleanu2009]. In single shares a large part of the call writing belongs to covered positions [@lakonishok2007]. That is an average over years and names. For one name on one evening it is a guess.

## The side of a trade, and how often it is wrong

Whoever adds up prints at the ask and at the bid uses the **quote rule**: above the middle a buy, below it a sale. Savickas and Wilson could compare it with exchange files that knew the truth. It was right for 83 % of the trades it could classify. The parts of complex index trades were wrong almost half the time [@savickas2003].

Suppose signs are wrong with chance $e$, and wrong at random. A true imbalance $\mu$ then shows as

$$ {#eq:shrink}
(1 - e)\,\mu - e\,\mu = (1 - 2e)\,\mu .
$$

With 17 % of errors two thirds of an imbalance are left. With one half nothing is left. That is the harmless kind of error: it makes a signal smaller. The next stage has errors of another kind.

::: example What volume and open interest do say
On a day 5,000 contracts trade and the open interest rises by 5,000. Then every one of them opened a position on both sides. If it rises by 1,000, at least 1,000 did, and nothing more is certain. If it does not change, all trades may have been holders who passed their options on.
:::

::: pitfall A name for what is not known
"Smart money", "customer flow", "dealer hedging": each puts a person into a record that has none. Ask which file the person came from. Some exchanges sell counts by type of customer, with openings and closings apart. A stream of prints is no such file.
:::

::: practice How to write it
- "Prints at the ask made up 62 % of the premium with a known side", and beside it the share whose side is known.
- "Under the convention that dealers are long calls and short puts, gamma is positive above 98."
- Never "dealers are long", unless the source names them.
:::

```python check
assert round(1 - 2*0.17, 2) == 0.66 and 1 - 2*0.5 == 0
import numpy as np
rng = np.random.default_rng(1)
true = np.where(rng.random(400000) < 0.6, 1, -1)
seen = np.where(rng.random(400000) < 0.17, -true, true)
assert abs(seen.mean() - 0.66*0.2) < 0.005
N, g = np.array([5, 3, 8]), np.array([0.02, 0.05, 0.03])
x, y = rng.random((2, 200000, 3))
G = ((x - y)*N*g).sum(axis=1)
assert abs(G).max() <= (N*g).sum() and G.min() < 0 < G.max()
```

=== code | implied-dealers-stale | Coin tosses that follow the price
skills: implied.trade-signs
minutes: 8
level: advanced

Options on one share, for one day. Every trade is a coin toss: heads buys, tails sells, and the coin knows nothing. The quote rule signs the trades. There is one flaw in the record. The quote it shows beside each print is half a minute old.

Think first. The rule will get some signs wrong. Will the net flow it reports be too small, or something else?

```python
import numpy as np
import matplotlib.pyplot as plt

rng = np.random.default_rng(12)
minutes, trades, late = 390, 30, 0.5
size = (minutes, trades)

# the share moves by some cents a minute; +1 buys and -1 sells
share = 0.10*rng.normal(size=minutes)
toss = rng.choice([-1, 1], size=size)

# most trades print at the bid or ask, some in between, some in the middle
place = rng.choice([1, 0.5, 0], size=size, p=[0.65, 0.20, 0.15])
print_price = 0.05*place*toss

# the option moves half as much as the share, and the quote is old
old_middle = -0.5*late*share[:, None]
sign = np.sign(np.round(print_price - old_middle, 6))

seen, true = sign.sum(axis=1), toss.sum(axis=1)
corr = lambda a, b: np.corrcoef(a, b)[0, 1]
print(f"signs that are right: {(sign == toss).mean():.0%}")
print(f"flow and share, same minute: {corr(seen, share):.2f}")
print(f"the true flow, same minute: {corr(true, share):.2f}")
print(f"flow and share, next minute: {corr(seen[:-1], share[1:]):.2f}")

plt.figure(figsize=(6, 3.7))
plt.plot(100*share, true, "o", color="C3", ms=3, label="true flow")
plt.plot(100*share, seen, "o", color="C2", ms=3, label="as signed")
plt.xlabel("move of the share in the minute, cents")
plt.ylabel("buys less sales in the minute")
plt.legend()
```

The signs are right in 88 cases of 100, better than the rule managed in the exchange's own files. Yet the reported flow follows the share like a shadow. The true flow is a cloud. In the *next* minute both know nothing.

Here is why. When the share rises, the old middle lies too low. Trades in the middle, and sales inside the spread, then look like buys. The errors are not random. They lean with the price, so the flow contains the price.

This is what makes a chart of net flow under a chart of the price so convincing. Before you believe that the one drives the other, ask how old the quotes were, and look at the next minute.

```python check
right = (sign == toss).mean()
assert round(100*right) == 88, right
assert corr(seen, share) > 0.8 and abs(corr(true, share)) < 0.05
assert abs(corr(seen[:-1], share[1:])) < 0.1
```

=== codechallenge | implied-dealers-tenth | One call in ten
skills: implied.trade-signs, implied.dealer-hedging
minutes: 14
level: advanced

The open options on SYA101 with one month to live, by strike. Compute what a page would show under the rule "long every call, short every put". It is the trade that gamma asks of the dealers for a move of 1 %, in millions of dollars of the fund.

Then ask how far the rule can be wrong before the sign turns. Suppose a share of the calls was *bought* by customers, so that dealers are short those.

```python starter
import numpy as np

strike = np.arange(85, 116, 5)
vol = np.array([27.6, 24.0, 19.4, 16.5, 15.4, 15.0, 14.9])/100
calls = 1000*np.array([1, 2, 6, 20, 28, 20, 8])
puts = 1000*np.array([12, 20, 24, 14, 4, 1, 0])
S, T = 100, 1/12

v = vol*np.sqrt(T)
d1 = np.log(S/strike)/v + v/2
# the bell at d1, over S times v
gamma = ...
# one contract is 100 shares: millions of dollars for a move of 1 %
size = 100*gamma*S*(0.01*S)/1e6

from_calls = ...
from_puts = ...
# long every call, short every put
rule = ...
# the largest gamma that the record allows
most = ...
# the share of calls bought at which the sign turns
turn = ...
```

```python tests
g = np.exp(-d1**2/2)/np.sqrt(2*np.pi)/(S*v)
assert np.allclose(gamma, g), "gamma: phi(d1)/(S v)"
a, b = (size*calls).sum(), (size*puts).sum()
assert np.isclose(from_calls, a), "calls: sum over the strikes"
assert np.isclose(from_puts, b), "puts: sum over the strikes"
assert np.isclose(rule, a - b), "the rule: calls less puts"
assert np.isclose(most, a + b), "at most: dealers hold every option"
assert np.isclose((1 - 2*turn)*a, b), "at turn, calls and puts must cancel"
print(f"by the rule {rule:.1f} million")
print(f"possible: {-most:.1f} to {most:.1f}")
print(f"the sign turns at {turn:.1%} of the calls")
```

```python solution
import numpy as np

strike = np.arange(85, 116, 5)
vol = np.array([27.6, 24.0, 19.4, 16.5, 15.4, 15.0, 14.9])/100
calls = 1000*np.array([1, 2, 6, 20, 28, 20, 8])
puts = 1000*np.array([12, 20, 24, 14, 4, 1, 0])
S, T = 100, 1/12

v = vol*np.sqrt(T)
d1 = np.log(S/strike)/v + v/2
gamma = np.exp(-d1**2/2)/np.sqrt(2*np.pi)/(S*v)
size = 100*gamma*S*(0.01*S)/1e6

from_calls = (size*calls).sum()
from_puts = (size*puts).sum()
rule = from_calls - from_puts
most = from_calls + from_puts
turn = (1 - from_puts/from_calls)/2
```

hint: The bell is `np.exp(-d1**2/2)/np.sqrt(2*np.pi)`. Then sum `size*calls` over the strikes.
hint: The record allows dealers to hold every option, calls and puts. That is the largest gamma.
hint: With a share x bought, the calls count (1 − 2x) times. Set that equal to the puts.
success: Not one call in ten has to be of the other kind, and the page says the opposite. Print this share beside every such figure.

=== read | implied-dealers-still | Nothing happened, and they had to buy
skills: implied.dealer-hedging, implied.trade-signs
minutes: 10
level: advanced

Take the open options of the last stage once more, and the usual rule: dealers long every call and short every put. Tonight the fund stands at 100, and tomorrow night it stands at 100. There is no news. No customer trades, and no volatility changes.

By tomorrow night those dealers have had to buy 3.9 million dollars of the fund. By their gamma, a move of 1 % would have made them trade 6.8 million.

What moved? The calendar. A call at 110 with a month to live may still end in the money. Every quiet day makes that less likely. Its delta shrinks, and so does the hedge against it.

::: statement One door for time and volatility
Let the price stand still. Over a short time $dt$ the delta of an option with volatility $\sigma$ and time $\tau$ left changes by

$$ {#eq:still}
d\Delta = \phi(d_1)\,d_2\,\Big(\frac{dt}{2\tau} - \frac{d\sigma}{\sigma}\Big),
$$

the same for the call and the put at one strike. So the passing of $dt$ does to a hedge what a fall of the volatility by the fraction $dt/2\tau$ of itself does.
:::

Traders have a name for each part. The one that comes with time is **charm**, the one that comes with volatility is **vanna**. They speak of two forces. The formula knows one.

::: proof Only the spread counts
Delta is $\Phi(d_1)$ for a call and $\Phi(d_1) - 1$ for a put. Time and volatility enter $d_1 = \log(S/K)/v + v/2$ only through $v = \sigma\sqrt\tau$. And

$$
\frac{\partial d_1}{\partial v} = -\frac{\log(S/K)}{v^2} + \frac12 = -\frac{d_2}{v} .
$$

So $d\Delta = -\phi(d_1)\,d_2\,dv/v$. The logarithm of $v$ changes by $dv/v = d\sigma/\sigma + d\tau/2\tau$, and $d\tau = -dt$.
:::

::: example What a day is worth
With 21 trading days left, $dt/2\tau$ is 1/42. A quiet day then works like a fall of the volatility from 16.5 to 16.1 %. With five days left it is a tenth, and the day works like a fall from 16.5 to about 14.8 %.
:::

## Which way they trade

As time passes the delta of a call runs to 1 where the price stands above the strike, and to 0 where it stands below. Here is what that means strike by strike. (The two ends, 85 and 115, add a quarter of a million.)

| Strike | 90 | 95 | 100 | 105 | 110 |
|---|---|---|---|---|---|
| Open calls less open puts, thousands | −18 | −18 | 6 | 24 | 19 |
| Bought on a quiet day, millions | 0.8 | 1.0 | 0.0 | 1.5 | 0.4 |

Under the rule both sides of the chain push the same way. Above the price the dealers are long calls. Below it they are short puts. Both are hedged with a short position in the fund, and both hedges shrink.

That is new. In gamma the calls and the puts pull against each other, and [one call in ten](/lab/option-implied-information/#implied-dealers-tenth) turned the sign. Here they add up. Turn round *every* call, and these dealers still buy, if only 0.4 million. In this chain the sign rests on one belief: that customers hold the puts. The record does not say so. It allows everything from a sale of 5.3 million to a purchase of 5.3.

::: pitfall Everybody knows that tomorrow comes
A trade that all can foresee should be in the price before it is made. If dealers have to buy next week, somebody can buy this week and sell to them. So a calendar of such trades is no calendar of gains. Where they leave a trace, that is a finding and not a theorem.
:::

::: practice One witness, not two
- Vanna and charm of one expiry are nearly one number in two units. When a quiet day and a falling volatility are said to push the same way, count one witness.
- Gamma is a slope, and good for small steps only. The 6.8 million for 1 % would really be 9.8 in a rise and 3.9 in a fall.
- Set the amount beside what is traded in a day. Four million dollars are much for a small fund and nothing for a large index.
- Print the assumption with it. Here the sign rests on who holds the puts. In a chain with more calls it would rest on the calls.
:::

::: aside What was found
Stivers and Sun followed the shares of the S&P 100 through the weeks that end with the monthly expiration. Their returns tend to be high in these weeks, and modestly low in the week after. The authors name two likely reasons for a part of it. Dealers reduce short hedges, and the risk that people see declines, as implied volatility shows [@stivers2013].

Baltussen, Terstegge and Whelan look at one hour of the month. Many derivatives on American share indices are settled at the opening of its third Friday. Prices at that opening stand too high, and by noon the excess is gone. The dealers' options lose delta during the night before, which is a reason to buy. The authors call that a plausible cause. Calls and futures pay too much and puts too little, and by their count some billions of dollars change hands each year [@baltussen2023].
:::

```python check
import numpy as np
from scipy.special import ndtr
strike = np.arange(85, 116, 5)
vol = np.array([27.6, 24.0, 19.4, 16.5, 15.4, 15.0, 14.9])/100
calls = 1000*np.array([1, 2, 6, 20, 28, 20, 8])
puts = 1000*np.array([12, 20, 24, 14, 4, 1, 0])
def parts(days, s=vol):
    v = s*np.sqrt(days/252)
    d1 = np.log(100/strike)/v + v/2
    return v, d1, d1 - v
bell = lambda x: np.exp(-x*x/2)/np.sqrt(2*np.pi)
v, d1, d2 = parts(21)
unit = 100*100/1e6                       # one contract, a delta of one
day = unit*(ndtr(parts(20)[1]) - ndtr(d1))
said = unit*bell(d1)*d2/42               # the formula, for a short time
bought = -(calls - puts)*day             # long calls, short puts
assert round(bought.sum(), 1) == 3.9
assert round(-((calls - puts)*said).sum(), 1) == 3.8
assert round((unit*bell(d1)/(100*v)*(calls - puts)).sum(), 1) == 6.8
moved = lambda S: unit*(ndtr(np.log(S/100)/v + d1) - ndtr(d1))
real = [round(abs(((calls - puts)*moved(S)).sum()), 1) for S in (101, 99)]
assert real == [9.8, 3.9], real
assert list((calls - puts)[1:6]//1000) == [-18, -18, 6, 24, 19]
assert list(np.round(bought[1:6], 1)) == [0.8, 1.0, 0.0, 1.5, 0.4]
assert ((calls + puts)*day).sum() > 0    # every call turned round
assert round((abs(day)*(calls + puts)).sum(), 1) == 5.3
assert round(16.5*(20/21)**0.5, 1) == 16.1 == round(16.5*(1 - 1/42), 1)
assert round(16.5*(4/5)**0.5, 1) == 14.8 and 1/(2*5) == 0.1
assert round(((calls + puts)*day).sum(), 1) == 0.4
assert abs(bought[0] + bought[6] - 0.25) < 0.01
fall = unit*(ndtr(parts(21, vol*(1 - 1/42))[1]) - ndtr(d1))
assert np.allclose(fall, day, atol=2e-6), (fall, day)
```

=== numeric | implied-dealers-bad-day | A day of three per cent
skills: implied.dealer-hedging
minutes: 4
level: advanced

A dealer sold a call on a share at a volatility of 32 % and hedges once a day. A year has 252 trading days. The share stands at 50, and the gamma of the call is 0.08. Today the share moves by 3 %. What is the dealer's result of the day on one option, in cents?

answer: -4.9
tol: 0.2
unit: cents
hint: Half of gamma times the squared price is 100 dollars.
hint: Time brings 0.32²/252 of that a day. The move costs 0.03² of it.
explain: 100 × (0.000406 − 0.0009) is −0.049 dollars. The break-even move is 32/15.9, about 2 %. A move of 3 % eats more than two days of theta.

```python check
answer = 100*0.5*0.08*50**2*(0.32**2/252 - 0.03**2)
assert round(32/252**0.5, 1) == 2.0
```

=== numeric | implied-dealers-quiet | A quiet day in points
skills: implied.dealer-hedging
minutes: 3
level: advanced

An option has a volatility of 24 % and eight trading days to live. For one day the price of its share stands still. By how many points would the volatility have to fall to change the delta as much as this day does?

answer: 1.5
tol: 0.06
unit: points
hint: Both enter the delta through the volatility times the root of the time.
hint: A day out of eight takes the fraction 1/(2 × 8) from it.
explain: 24 over 16 is 1.5. Taken exactly, the root of 7/8 gives 1.55. The nearer the expiry, the more a quiet day is worth.

```python check
import numpy as np
answer = 24/(2*8)
assert round(24*(1 - np.sqrt(7/8)), 2) == 1.55
```

=== quiz | implied-dealers-ask | Somebody paid the ask
skills: implied.trade-signs
minutes: 3
level: advanced

Two thousand calls on SYB202 print at the ask, in a single trade. What do you know?

- [ ] A customer has opened a bet on a rise. :: Four guesses in one sentence: customer, opened, bet, rise.
- [x] The buyer hurried more than the seller. :: The buyer came to the seller's price. The record says no more than that.
- [ ] Dealers are now short 2,000 calls and will buy shares. :: Only if a dealer was the seller, and only what that dealer does not hold already.
- [ ] The open interest will be higher by 2,000 tomorrow. :: Only if both sides opened. It can also fall by 2,000.
hint: Which of these words can be read off the print and the quote?
explain: A print beside a quote says which side waited and which side came. Who they are, and why they came, stands in no public record.

=== multi | implied-dealers-check | What can be checked
skills: implied.trade-signs
minutes: 4
level: advanced

You have prices, quotes, volume and open interest, and nothing else. Which claims can you test with them?

- [x] On expiration days shares close near a strike more often than on other days. :: Closing prices and strikes are in the record.
- [x] On Tuesday every trade at this strike opened a position on both sides. :: It is true when the open interest rose by the whole volume.
- [ ] Dealers were short gamma during the fall on Wednesday. :: No entry says who held the options.
- [x] Flow signed by the quote rule says nothing about the next hour. :: Both are measured, so the claim can fail.
- [ ] The buyers on Thursday were better informed than the sellers. :: What followed can be measured. Who knew what, and who bought, cannot.
hint: For each claim, name the column that would prove it wrong.
explain: A claim about prices and counts can be tested. A claim about persons needs a file with persons in it.

=== case | implied-dealers-line | A line that means nothing
skills: implied.trade-signs, implied.dealer-hedging
minutes: 9
level: advanced

A newsletter draws a line under the price of a fund every evening: the "flip level", computed from open interest under the usual rule. "Above the line dealers lean and the market is calm. Below it they chase, and it is wild." It shows ten years.

| Volatility of the next day, % a year | |
|---|---|
| Fund closed above the line | 14.2 |
| Fund closed below the line | 17.2 |
| t statistic of the difference | 5.6 |

```python check
import numpy as np
rng = np.random.default_rng(11)
n, h = 2770, 0.16**2/252
quiet, r = h*(1 - 0.03 - 0.07 - 0.88), np.zeros(2770)
for t in range(n):
    r[t] = h**0.5*rng.normal()
    h = quiet + (0.03 + 0.14*(r[t] < 0))*r[t]**2 + 0.88*h
r = r[250:]
price = 100*np.exp(r.cumsum())
average = np.convolve(price, np.ones(20)/20, "valid")
price, after = price[19:-1], r[20:]
flip = np.round(average) + rng.choice([-1, 0, 1], size=len(average))
wild = lambda x: 100*np.sqrt(252*np.mean(x**2))
told = [(14.2, 17.2, 5.6), (14.1, 17.3, None)]
for line, row in zip((flip[:-1], average[:-1]), told):
    low = price < line
    a, b = wild(after[~low]), wild(after[low])
    assert (round(a, 1), round(b, 1)) == row[:2], (a, b)
    X, y = np.c_[np.ones(len(low)), low], abs(after)
    c = np.linalg.lstsq(X, y, rcond=None)[0]
    e, V = y - X@c, np.linalg.inv(X.T@X)
    t = c[1]/np.sqrt((V@(X.T*e**2)@X@V)[1, 1])
    assert row[2] is None or round(t, 1) == row[2], t
```

step: The table is computed correctly. What does it show?
- [x] Days after a close below the line were wilder. :: That much, and no reason for it.
- [ ] Dealers chase the price below the line. :: It shows volatility, not dealers.
- [ ] Nothing, since 3 points are a small difference. :: It is clear beyond doubt in ten years of days.
- [ ] The flip level was computed correctly. :: The level would need the dealers' positions to be checked.
explain: A difference this clear asks for an explanation. The newsletter offers one. Look for others before you buy it.

step: What do you compare the line with?
- [ ] The same line in another decade. :: It would probably separate the days there too, for the same unknown reason.
- [ ] The volatility index of the same evening. :: Worth doing later. It does not say whether *this* line needs options.
- [ ] The line of another newsletter on the same fund. :: It is drawn by the same rule.
- [x] A line without options: the average of 20 closes. :: If that separates the days as well, options are not needed for the story.
explain: Give the rival the same task. The average of the last 20 closes gives 14.1 above it and 17.3 below it. That is as good as the flip level.

step: Why does an average of old prices separate calm days from wild ones?
- [ ] Dealers trade when the price crosses an average. :: This market has no dealers, as you will see.
- [ ] By chance: many lines were tried before this one. :: One line was tried, and the difference has a t statistic above 5.
- [x] Falls put the price below it and make days wilder. :: Volatility rises more after a fall than after a rise.
- [ ] Old prices tell the direction of the next day. :: Nothing was said about direction.
explain: The record comes from a simulated market in which volatility reacts to falls and nobody hedges. Its "flip level" is made of strikes near the prices of the last weeks, as open interest usually is. So it trails the price, and any line that trails the price will "work".

step: Which finding would speak for the dealers?
- [ ] The t statistic gets larger over twenty years. :: More years of the same comparison make the same two explanations clearer.
- [x] Known dealer positions still separate the days below the average. :: Then something is left that past prices do not explain.
- [ ] All of the worst days lie below the line. :: They would lie below any line that trails the price.
- [ ] Several newsletters agree on where the line runs. :: They share the rule, so they share its errors.
explain: Compare like with like, and measure the sign instead of assuming it. There is evidence that the hedging of market makers changes the volatility of shares [@ni2021]. It does not come from a line in a chart.
