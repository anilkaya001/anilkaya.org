---
course: financial
module: realised
title: 6 · Volatility you can measure
summary: Cut the day into minutes, add the squares, and judge forecasts with a fair ruler.
---

=== read | financial-realised-idea | One close, many minutes
skills: financial.realised-variance
minutes: 9
level: advanced

On 17 November 2004 a Google share closed at 172.50 dollars. The day before it had closed at 172.54. A quiet day, says the return: −0.02 %. In between, the price had been down to 169.00 and up to 177.50.

Everything so far took one return from each day. One return is one draw. It tells you as much about the spread of a day as one throw tells you about a die.

So how volatile was yesterday, and can it be known at all?

## Cut the day

Take an invented share on a calm day, with a true volatility of 1.1 %. Estimate its variance by the square of the return from close to close. That square is right on average and hopeless on any single day. Now cut the day into pieces, square the return of each piece, and add.

| The day is cut into | Pieces | Typical error of the variance |
|---|---|---|
| one piece | 1 | 141 % |
| half hours | 13 | 39 % |
| quarters of an hour | 26 | 28 % |
| five minutes | 78 | 16 % |
| minutes | 390 | 7 % |

The day has not changed. Only the ruler got finer.

::: statement Realised variance
Cut a day into $m$ pieces with log returns $r_1, \dots, r_m$. Given the path that volatility took, let them be independent normal draws with mean zero and variances $V_1, \dots, V_m$. The variance the day truly had is $V = \sum_i V_i$. Then

$$
\mathrm{RV} = \sum_{i=1}^{m} r_i^2, \qquad \E[\mathrm{RV}] = V, \qquad \Var(\mathrm{RV}) = 2\sum_{i=1}^{m} V_i^2.
$$

When every piece carries the same share, the standard error is $V\sqrt{2/m}$.
:::

The square root of RV is the realised volatility. It is in the units of a return, and its relative error is half as large.

::: proof Count squares, not returns
A normal draw with variance $V_i$ has $\E[r_i^2] = V_i$ and $\E[r_i^4] = 3V_i^2$. So $\Var(r_i^2) = 3V_i^2 - V_i^2 = 2V_i^2$. Independent pieces add up, first the means and then the variances.

With equal shares $V_i = V/m$, the sum is $2V^2/m$. Uneven shares make it larger, because $\sum V_i^2 \ge V^2/m$. A day with a wild opening needs more pieces for the same error.

How volatility moves from piece to piece was left open, except that the returns must not drive it. Where falls stir volatility, returns are no longer normal once its path is given. The general theory allows for that, and for other laws. For any price that leaves no riskless gain, the sum of squares settles on what is called the quadratic variation of the price [@andersen2003; @barndorff2002].
:::

## Why this works for how far, and never for where

You tried the same trick on the average return in [module 1](/lab/financial-econometrics-risk-factor-models/#financial-returns-worked), and it failed. Add returns, and the minutes cancel until two prices are left. Add their squares, and nothing cancels.

**Look more often and you learn how far a price travels, never where it is going.** Volatility needs more looks. A mean return needs more years.

## Two prices instead of four hundred

Minute prices cost money. The highest and the lowest price of the day stand in every newspaper. In 1980 Parkinson turned them into a variance [@parkinson1980]:

$$
\hat V = \frac{(\log H - \log L)^2}{4\log 2}.
$$

It is right on average for a price that wanders without drift at a constant volatility. In a simulation its typical error is 63 %, against 141 % for one squared return. That makes one range worth about five returns.

Google shows what this buys. The size of one day's return has a correlation of 0.15 with the size of the next. The range of one day has a correlation of 0.46 with the next range. The memory was there all along. The ruler was too coarse.

::: pitfall The exchange closes, the news does not
A range knows only the hours when people trade. Of the variance of Google's daily return, 41 % arose between one evening's close and the next opening. Half of that came in sixteen nights, those after a quarterly report. Minutes of the day do not see it either. Add the squared return of the night, or say "daytime volatility" and mean it.
:::

::: practice What to write down
- The ruler, in words: "78 squared five-minute returns, plus the squared return of the night".
- The error beside the number. With 78 pieces the volatility is known to about 8 %.
- Five minutes is a good first choice. Liu, Patton and Sheppard set more than 400 recipes against it on 31 assets. They conclude that it is difficult to significantly beat [@liu2015].
- For a year, multiply the variance by 252. The volatility grows by the root of that.
:::

::: aside What 21 days know
On the [page of a name](/flows/ticker/) in Flows, realised volatility is the standard deviation of the last 21 daily returns. By the statement above such a variance has an error of about 31 %, and the volatility one of 15 %. Fat tails make it larger. So read a realised 30 % as "somewhere between 21 and 39".
:::

Prices come by the second. Why stop at five minutes? The dial has the answer.

```python check
import numpy as np
import matplotlib.cbook as cbook
rng = np.random.default_rng(1)
told = {1: 141, 13: 39, 26: 28, 78: 16, 390: 7}
for m, error in told.items():
    assert round(100*np.sqrt(2/m)) == error
    rv = 1.21*rng.chisquare(m, 200000)/m
    assert abs(rv.std()/rv.mean() - np.sqrt(2/m)) < 0.02
assert round(100*np.sqrt(1/(2*78))) == 8
assert round(100*np.sqrt(2/21)) == 31 and round(100*np.sqrt(1/42)) == 15
off = 1.96*30*np.sqrt(1/42)
assert (round(30 - off), round(30 + off)) == (21, 39)
d = cbook.get_sample_data("goog.npz", np_load=True)["price_data"]
k = int(np.flatnonzero(d["date"] == np.datetime64("2004-11-17"))[0])
assert (d["close"][k - 1], d["close"][k]) == (172.54, 172.50)
assert (d["low"][k], d["high"][k]) == (169.00, 177.50)
assert round(100*(d["close"][k]/d["close"][k - 1] - 1), 2) == -0.02
r = np.diff(np.log(d["close"]))
night = np.log(d["open"][1:]/d["close"][:-1])
assert round((night**2).sum()/(r**2).sum(), 2) == 0.41
# the mornings after a report on the quarter
report = ["2004-10-22", "2005-02-02", "2005-04-22", "2005-07-22",
          "2005-10-21", "2006-02-01", "2006-04-21", "2006-07-21",
          "2006-10-20", "2007-02-01", "2007-04-20", "2007-07-20",
          "2007-10-19", "2008-02-01", "2008-04-18", "2008-07-18"]
told = np.isin(d["date"][1:], np.array(report, "datetime64[D]"))
part = (night[told]**2).sum()/(night**2).sum()
assert told.sum() == 16 and round(part, 2) == 0.53, part
def one_day(x):
    x = x - x.mean()
    return x[1:] @ x[:-1]/(x @ x)
wide = np.log(d["high"]/d["low"])[1:]
assert (round(one_day(abs(r)), 2), round(one_day(wide), 2)) == (0.15, 0.46)
steps = 23400
errors = []
for _ in range(20):
    x = np.cumsum(rng.normal(size=(100, steps)), axis=1)/np.sqrt(steps)
    high, low = np.maximum(x.max(1), 0), np.minimum(x.min(1), 0)
    errors.append((high - low)**2/(4*np.log(2)) - 1)
errors = np.concatenate(errors)
assert abs(errors.mean()) < 0.03
spread = errors.std()
assert 0.58 < spread < 0.67 and 4 < 2/spread**2 < 6, spread
```

=== interactive | financial-realised-dial | How often should you look?
skills: financial.realised-variance
minutes: 6
level: advanced
param: vol | True volatility of the day, % | 0.5 to 3 by 0.1 | 1.1
param: cents | Gap between buying and selling, cents | 0 to 6 by 1 | 2
param: jump | One leap during the day, % | 0 to 3 by 0.5 | 0

A share of 50 dollars trades every second, sometimes at the buying price and sometimes at the selling price. The picture shows the volatility you would report if you looked every second, every two seconds, and so on up to once an hour. The dotted line is the truth.

Before you touch anything, say what happens on the left when the gap closes to 0. Then give the day a leap of 2 % and see which of the two lines notices.

```python
import numpy as np
import matplotlib.pyplot as plt

rng = np.random.default_rng(6)
vol, cents, jump = {{vol}}, {{cents}}, {{jump}}
days, seconds, price = 40, 23400, 50

# the true price second by second, in % of its level
move = rng.standard_normal((days, seconds), dtype=np.float32)
move *= vol/np.sqrt(seconds)
move[np.arange(days), rng.integers(100, seconds - 100, days)] += jump
true = np.cumsum(move, axis=1)
# the screen shows the last trade: half a gap above it or below, in %
half = cents/2/price
seen = true + half*(2*rng.integers(0, 2, true.shape) - 1)

every = np.array([1, 2, 5, 10, 20, 30, 60, 120, 300, 600, 1200, 3600])
squares, pairs = [], []
for s in every:
    r = np.diff(seen[:, ::s], axis=1)
    m = r.shape[1]
    # m pieces of s seconds may stop short of the evening: fill it up
    whole = (seconds - 1)/(m*s)
    squares.append(whole*(r**2).sum(1).mean())
    beside = abs(r[:, 1:]*r[:, :-1]).sum(1).mean()
    pairs.append(whole*np.pi/2*m/(m - 1)*beside)
rv, bv = np.sqrt(squares), np.sqrt(pairs)

plt.figure(figsize=(6, 3.7))
plt.plot(every, rv, "o-", color="C1", label="squares")
plt.plot(every, bv, "o-", color="C0", ms=4, lw=1, label="neighbours")
plt.axhline(vol, color="C3", ls=":", label="the truth")
plt.legend()
plt.xscale("log")
plt.xticks([1, 10, 60, 300, 3600],
           ["1 s", "10 s", "1 min", "5 min", "1 hour"])
plt.ylim(0, 1.15*max(rv.max(), bv.max()))
plt.ylabel("volatility of the day, %")
plt.xlabel("time between two looks")
print(f"the truth                {vol:.2f} %")
print(f"looking every second     {rv[0]:.2f} %")
print(f"looking every 5 minutes  {rv[8]:.2f} %")
if half:
    looks = (vol**2/(2*half**2))**(2/3)
    print(f"best is a look every {390/looks:.1f} minutes")
```

The left end says little about the day. It measures the gap, and neither line escapes that. Close the gap, and it falls to the truth. A leap is another matter. It lifts the line of squares for good, while the line of neighbours forgets it as the pieces become finer. The next lesson takes both apart.

=== read | financial-realised-noise | Two things that are not volatility
skills: financial.realised-variance
minutes: 10
level: advanced

Watch the invented share of 50 dollars for one calm day, second by second. With 23,400 squared returns the error of its variance should be 1 %. The root of the sum says 4.5 % a day. The truth is 1.1 %. Tomorrow it will be four times too high again.

Nothing is wrong with the arithmetic. The ruler measures something else as well.

## The counter

Nobody trades at *the* price. A buyer pays a cent more, a seller gets a cent less, and the last trade on the screen hops between the two. So every return you see is the move of the price, plus the new hop, minus the old one. Over an hour the hop is nothing. Over a second it is nearly everything.

::: statement What a look costs
You see the log price plus a hop. The hops are independent of the price and of each other, with mean zero and variance $\omega^2$. With $m$ looks a day,

$$ {#eq:hop}
\E[\mathrm{RV}] = V + 2m\,\omega^2.
$$

Near its lowest point the mean squared error is about $2V^2/m + 4m^2\omega^4$. That is smallest at

$$ {#eq:best}
m^{*} = \left(\frac{V}{2\omega^2}\right)^{2/3}.
$$
:::

In per cent, the calm day has $V = 1.1^2 = 1.21$, and one cent of 50 dollars is a hop of 0.02. That makes 132 looks, one every three minutes. Zhang, Mykland and Aït-Sahalia worked out this best frequency in 2005 [@zhang2005].

::: proof Two errors that pull against each other
A return you see is $r_i + u_i - u_{i-1}$. Its square has mean $V_i + 2\omega^2$, because price and hops are independent and two hops have twice the variance of one. Add $m$ of them and you have [eq:hop].

So the bias is $2m\omega^2$, and it grows with every look. The chance error of the first lesson, $2V^2/m$, shrinks with every look. The variance also holds two small terms with $\omega^2$ in them. Near the best point they are minor, and they are left out here.

Set the slope of $2V^2/m + 4m^2\omega^4$ to zero: $-2V^2/m^2 + 8m\,\omega^4 = 0$. Hence $m^3 = V^2/(4\omega^4)$, which is [eq:best].
:::

Five minutes is therefore no laziness. It is a truce between two errors. You can do better by using every second twice.

Start a five-minute grid at each of 300 seconds, and average the 300 sums. With $\bar m$ looks in each, that average holds $V + 2\bar m\,\omega^2$. The sum over all $M$ seconds holds $V + 2M\omega^2$. Take the share $\bar m/M$ of the second away from the first. The hops cancel, and $(1 - \bar m/M)\,V$ is left. This two-scales recipe [@zhang2005] takes the typical error from 17 % to 13 % here. (Averaging the grids does most of that. Taking the hops out counts more when they are large.) Realised kernels go further still [@barndorff2008].

## The leap

On 18 April 2008 Google opened 19 % above the last close. By its square that was the wildest day of the four years. Whoever traded in it saw a lively one, and no more. It closed within 1 % of its opening, its low and high lay 4.3 % apart, and one day in nine was wilder than that.

A wild day tends to be followed by another. A leap need not be. So you want the two apart, and there is a trick: multiply neighbours.

::: statement Bipower variation
$$
\mathrm{BV} = \frac{\pi}{2}\cdot\frac{m}{m-1}\sum_{i=2}^{m} |r_i|\,|r_{i-1}|.
$$

Let volatility change little from one piece to the next. Let the price make a few leaps, of sizes $J_1, J_2$ and so on. As the pieces become finer, BV settles on $V$, and RV settles on $V + \sum_k J_k^2$.
:::

::: proof Why neighbours do not see a leap
A normal draw with variance $V_i$ has $\E|r_i| = \sqrt{2/\pi}\,\sqrt{V_i}$. Two independent neighbours have a product with mean $\tfrac{2}{\pi}\sqrt{V_i V_{i-1}}$, which is close to $\tfrac{2}{\pi}V_i$. The factor $\pi/2$ undoes it, and $m/(m-1)$ makes up for the missing first pair.

A leap $J$ enters RV as $J^2$, however fine the pieces. In BV it enters two products only, each time beside an ordinary return. Those returns shrink towards zero as the pieces become finer, and take the leap with them. Barndorff-Nielsen and Shephard gave the idea in 2004 [@barndorff2004].
:::

It works slowly. Give the calm day a leap of 2.5 % and cut it into 78 pieces. RV then says 7.5 on average, BV 2.0, and the truth is 1.21. Take the *smaller* of two neighbours instead of their product, and the leap has nowhere to hide: 1.26 [@andersen2012]. You will write both below.

::: pitfall When the ruler is rough, the world looks rough
In 2018 Gatheral, Jaisson and Rosenbaum found that log volatility moves like a very jagged path: a roughness index of 0.1, where ordinary diffusion has 0.5 [@gatheral2018]. Cont and Das answered in 2024 that measuring alone can do this. Realised variance looks rough even when the true volatility is not [@cont2024].

You can check the second claim. Simulate an ordinary volatility, with an index near 0.5. Measure it with 78 returns a day, and the index comes out at 0.24. That does not settle the first claim. It shows what a referee will ask: what does your estimate say when the ruler is the only thing that shakes?
:::

::: practice Before you trust the sum
- Draw it first: realised volatility against the time between looks. Where the curve is flat, the ruler is honest.
- Print RV and BV side by side. Speak of a leap only when their gap is large against its own error.
- Never compare a one-second number of one share with that of another. You would compare their gaps between buying and selling.
:::

```python check
import numpy as np
from scipy.signal import lfilter
import matplotlib.cbook as cbook
rng = np.random.default_rng(6)
V, w, S = 1.21, 100*0.01/50, 23400
assert abs(w - 0.02) < 1e-12 and round(100*np.sqrt(2/S)) == 1
p = np.cumsum(rng.normal(size=(200, S))*np.sqrt(V/S), axis=1)
q = p + w*rng.choice([-1.0, 1.0], size=p.shape)
fast = (np.diff(q, axis=1)**2).sum(1)
assert round(np.sqrt(fast.mean()), 1) == 4.5
assert abs(fast.mean() - (V + 2*S*w*w)) < 0.05
best = (V/(2*w*w))**(2/3)
assert round(best) == 132 and round(390/best) == 3
sums = np.array([(np.diff(q[:, k::300], axis=1)**2).sum(1)
                 for k in range(300)])
one = np.sqrt(((sums[0] - V)**2).mean())/V
share = (S - 300 + 1)/300/S
two = (sums.mean(0) - share*fast)/(1 - share)
both = np.sqrt(((two - V)**2).mean())/V
assert 0.14 < one < 0.20 and 0.10 < both < 0.155 and both < one, (one, both)
# over 3,000 days: 17.4, 13.1, and 13.5 with the grids averaged only
plain = np.sqrt(((sums.mean(0) - V)**2).mean())/V
assert one - plain > 0.8*(one - both)
r = rng.normal(size=(20000, 78))*np.sqrt(V/78)
r[np.arange(20000), rng.integers(2, 76, 20000)] += 2.5
a = abs(r)
pair = np.pi/2*78/77*(a[:, 1:]*a[:, :-1]).sum(1).mean()
low = np.pi/(np.pi - 2)*78/77
low *= (np.minimum(a[:, 1:], a[:, :-1])**2).sum(1).mean()
assert abs((r**2).sum(1).mean() - 7.47) < 0.04
assert abs(pair - 1.97) < 0.03 and abs(low - 1.26) < 0.02, (pair, low)
d = cbook.get_sample_data("goog.npz", np_load=True)["price_data"]
k = int(np.flatnonzero(d["date"] == np.datetime64("2008-04-18"))[0])
assert round(100*(d["open"][k]/d["close"][k - 1] - 1)) == 19
assert abs(d["close"][k]/d["open"][k] - 1) < 0.01
wide = np.log(d["high"]/d["low"])
assert round(100*wide[k], 1) == 4.3 and 8.5 < 1/np.mean(wide > wide[k]) < 9.5
r = np.diff(np.log(d["close"]))
assert np.argmax(abs(r)) == k - 1
def index(x, lags=(1, 2, 3, 4, 5, 10, 20, 50)):
    gap = [np.mean((x[j:] - x[:-j])**2) for j in lags]
    return np.polyfit(np.log(lags), np.log(gap), 1)[0]/2
keep = 0.5**(1/60)
true, seen = [], []
for _ in range(20):
    u = rng.normal(size=3000)*0.6*np.sqrt(1 - keep**2)
    x = lfilter([1], [1, -keep], u)[500:]
    true.append(index(x))
    seen.append(index(x + np.log(rng.chisquare(78, 2500)/78)))
assert np.mean(true) > 0.43 and abs(np.mean(seen) - 0.24) < 0.015
```

=== code | financial-realised-alarm | The alarm that rang for a month
skills: financial.realised-variance, financial.volatility-forecasts
minutes: 14
level: advanced

On Friday 18 April 2008 Google closed 20 % higher. GARCH reads closing prices and nothing else. What does it expect for the Monday after, and for the month?

The dots are each day's own testimony: the volatility read from its highest and lowest price. Leave `nu` alone in the first run. It is there for the second.

```python
import numpy as np
import matplotlib.pyplot as plt
import matplotlib.cbook as cbook
from scipy.optimize import minimize

nu = 1e9  # GARCH with normal shocks. Then try: 4.4

# Google, every trading day from August 2004 to October 2008
d = cbook.get_sample_data("goog.npz", np_load=True)["price_data"]
day, close = d["date"][1:], d["close"]
r = 100*np.diff(np.log(close))
square = (r - r.mean())**2
# Parkinson: a day's volatility from its high and its low, in %
seen = 100*np.log(d["high"]/d["low"])[1:]/np.sqrt(4*np.log(2))

def weight(s, v):
    # how much of a square s is heard when the variance was v
    return (nu + 1)/(nu - 2 + s/v)

def variances(theta):
    # tomorrow = w + a * the square that was heard + b * today's
    w, a, b = theta
    v = [square.mean()]
    for s in square[:-1].tolist():
        v.append(w + a*weight(s, v[-1])*s + b*v[-1])
    return np.array(v)

def misfit(theta):
    if min(theta) <= 0 or theta[1] + theta[2] >= 1:
        return 1e9
    v = variances(theta)
    return np.sum(np.log(v) + (nu + 1)*np.log1p(square/v/(nu - 2)))

fit = minimize(misfit, [0.1, 0.05, 0.9], method="Nelder-Mead")
v = variances(fit.x)
expected = np.sqrt(v)

leap = int(np.flatnonzero(day == np.datetime64("2008-04-18"))[0])
crash = int(np.flatnonzero(day == np.datetime64("2008-09-29"))[0])
print(f"the leap is heard at {weight(square[leap], v[leap]):.0%}")
print("% a day                  expected   came")
print(f"Friday 18 April        {expected[leap]:10.1f}")
print(f"the Monday after       {expected[leap + 1]:10.1f}"
      f"{seen[leap + 1]:7.1f}")
for name, days in [("the 20 days after", slice(leap + 1, leap + 21)),
                   ("after the crash", slice(crash + 1, None))]:
    print(f"{name:<23}{np.sqrt(np.mean(v[days])):10.1f}"
          f"{np.sqrt(np.mean(r[days]**2)):7.1f}")

away = np.arange(-40, 45)
plt.figure(figsize=(6, 3.7))
plt.plot(away, seen[leap + away], "o", color="C0", ms=4,
         label="from the day's range")
plt.plot(away, expected[leap + away], color="C1",
         label="expected the evening before")
plt.axvline(0, color="C3", ls=":")
plt.ylim(0, 6.6)
plt.legend()
plt.xlabel("trading days before and after 18 April 2008")
plt.ylabel("volatility of the day, %")
```

The model doubled its number overnight, from 2.5 to 5.0 %. The Monday shook by 1.4 %, and the night before it by nothing. For a month GARCH expected 4 % a day, and less than 2 % came. A leap of 18 log points and a storm of 18 points are the same number to it.

The dots knew on the first evening. Andersen, Bollerslev and Diebold found in 2007 that the part of volatility made of jumps lasts much less long than the rest. Forecasts improve when the two parts are kept apart [@andersen2007]. Hansen, Huang and Shek let GARCH hear a measured volatility beside the return, and it fits much better [@hansen2012].

## A model that doubts

And if closing prices are all you have? Then the model can at least ask whether it believes the return.

Let $\sigma^2$ be the variance it expected and $r$ the return that came. Under a normal law the log-likelihood of the day has the slope $(r^2 - \sigma^2)/(2\sigma^4)$ in $\sigma^2$. Apart from the pull to its level, GARCH adds $\alpha\,(r^2 - \sigma^2)$ to its variance: it takes a step along that slope. Creal, Koopman and Lucas made this a recipe for any law [@creal2013]. Under Student's law with $\nu$ degrees of freedom the bracket becomes

$$
c\,r^2 - \sigma^2, \qquad c = \frac{\nu + 1}{\nu - 2 + r^2/\sigma^2}.
$$

With $\nu = 4.4$, the value that fits this record best, a return of the usual size is heard at 1.6 times its square. The leap of that Friday was nearly seven volatilities wide, and is heard at a ninth.

Now set `nu = 4.4` and run again. The Monday falls from 5.0 to 3.2 %, and the month from 4.0 to 2.8. Fat tails alone would not have done it. A GARCH with Student shocks that hears every square in full expects 5.1 % for the Monday.

Both fits know all four years. Fitted on the days up to that Friday alone, the two expect 4.8 and 3.1 % for the Monday.

**Doubt has a price.** After the crash of 29 September 2008 the storm was real. The model that doubts expected 3.9 % a day, GARCH 4.2, and 5.7 came.

```python check
assert (round(expected[leap], 1), round(expected[leap + 1], 1)) == (2.5, 5.0)
assert round(seen[leap + 1], 1) == 1.4 and round(weight(10, 10), 6) == 1
assert abs(100*np.log(d["open"][leap + 2]/close[leap + 1])) < 0.01
month, storm = slice(leap + 1, leap + 21), slice(crash + 1, None)
rms = lambda x: round(np.sqrt(np.mean(x)), 1)
assert (rms(v[month]), rms(r[month]**2)) == (4.0, 1.7)
assert (rms(v[storm]), rms(r[storm]**2)) == (4.2, 5.7)
assert round(100*(close[leap + 1]/close[leap] - 1)) == 20
assert round(r[leap]) == 18
nu, plain = 4.4, weight
fit = minimize(misfit, [0.1, 0.05, 0.9], method="Nelder-Mead")
v = variances(fit.x)
assert round(v[leap + 1]**0.5, 1) == 3.2
assert (rms(v[month]), rms(v[storm])) == (2.8, 3.9), (rms(v[month]), rms(v[storm]))
assert 6.5 < (square[leap]/v[leap])**0.5 < 7
assert round(1/weight(square[leap], v[leap])) == 9
assert round(weight(10, 10), 1) == 1.6
# both models once more, fitted on the days up to that Friday alone
whole, known = square, r[:leap + 1]
square = (known - known.mean())**2
for nu, told in ((1e9, 4.8), (4.4, 3.1)):
    w, a, b = q = minimize(misfit, [0.1, 0.05, 0.9], method="Nelder-Mead").x
    last, s = variances(q)[-1], square[-1]
    monday = np.sqrt(w + a*weight(s, last)*s + b*last)
    assert round(monday, 1) == told, (nu, monday)
square = whole
# a fat-tailed law that still hears every square in full
weight = lambda s, v: 1
nu = 4.13
fit = minimize(misfit, [0.1, 0.05, 0.9], method="Nelder-Mead")
assert round(variances(fit.x)[leap + 1]**0.5, 1) == 5.1
# the two slopes, by a small step
nu, weight, V, R = 4.4, plain, 5.0, 12.0
law = lambda V: -np.log(V)/2 - (nu + 1)/2*np.log1p(R**2/V/(nu - 2))
slope = (law(V + 1e-5) - law(V - 1e-5))/2e-5
assert abs(slope - (weight(R**2, V)*R**2 - V)/(2*V*V)) < 1e-6
normal = lambda V: -np.log(V)/2 - R**2/V/2
slope = (normal(V + 1e-5) - normal(V - 1e-5))/2e-5
assert abs(slope - (R**2 - V)/(2*V*V)) < 1e-6
```

=== read | financial-realised-judge | The forecaster who halves everything
skills: financial.volatility-forecasts
minutes: 10
level: advanced

For 524 evenings four recipes forecast the variance that Google will have the next day, from its opening to its close. A fifth person takes the last recipe and divides every number by two.

Now judge them. Nobody saw the true variance, so let the day's squared return stand in for it. It is right on average.

| Forecast | Average absolute error | QLIKE |
|---|---|---|
| the average so far | 3.87 | 2.25 |
| yesterday's own number | 3.68 | 2.62 |
| a fading average | 3.26 | 1.98 |
| day, week and month together | 3.33 | 1.99 |
| the same, divided by two | **3.03** | 2.36 |

By the average distance, the winner is the one who halves. That person knows nothing the others do not know. The judge is bent.

::: statement Fair losses
Let $\sigma^2$ be tomorrow's variance, given what is known tonight. Let $\hat V$ be a stand-in with $\E[\hat V] = \sigma^2$, given the same. Suppose a loss has the form

$$ {#eq:fair}
L(\hat V, h) = a(h) + b(h)\,\hat V + c(\hat V).
$$

Then the gap in expected loss between two forecasts $h$ is the same as if $\sigma^2$ itself had been seen. Two losses of this form are lowest at $h = \sigma^2$:

$$
(\hat V - h)^2 \qquad\text{and}\qquad \mathrm{QLIKE} = \frac{\hat V}{h} + \log h.
$$

Under absolute error, with normal shocks and a squared return as stand-in, the best forecast is $0.455\,\sigma^2$.
:::

QLIKE is often written $\hat V/h - \log(\hat V/h) - 1$, which is zero for a perfect hit. The two forms differ by a term without the forecast, so they rank alike.

::: proof The stand-in may enter as a straight line only
Take the expected gap between $h$ and $g$. The term $c(\hat V)$ cancels, and what is left is $a(h) - a(g) + [\,b(h) - b(g)\,]\,\sigma^2$. Only the mean of the stand-in has survived, however noisy it is.

Squared error is $h^2 - 2h\hat V + \hat V^2$. Its expected slope is $2h - 2\sigma^2$. QLIKE has the expected slope $-\sigma^2/h^2 + 1/h$. Both are zero at $h = \sigma^2$ only, negative below it and positive above.

Absolute error is lowest at the median, and a square of a normal shock has a low one. Half of all normal draws lie within 0.6745 of zero, so half of their squares lie below $0.6745^2 = 0.455$.
:::

On Google's 524 days the best factor to multiply the forecasts by is 0.43 under absolute error, and 1.06 under QLIKE. Patton worked out in 2011 exactly which losses survive a noisy stand-in [@patton2011].

## Do not blame the forecast for the ruler

::: example A perfect forecast scores 14 %
An invented share has $\sigma_{t+1}^2 = \omega + 0.10\,r_t^2 + 0.87\,\sigma_t^2$ and normal shocks. Hand its true $\sigma^2$ to a forecaster every evening. How much of the squared returns does this perfect forecast explain? 14 %. Take realised variance from 78 pieces a day as the ruler, and the very same forecast explains 93 %.

There is a ceiling. If the shocks have kurtosis $\kappa$, a perfect forecast has

$$
R^2 = \frac{\E[\sigma^4] - \E[\sigma^2]^2}{\kappa\,\E[\sigma^4] - \E[\sigma^2]^2} < \frac{1}{\kappa}.
$$

That is one third for normal shocks and less for fat tails.
:::

By that ruler the volatility models of the 1990s looked poor. Andersen and Bollerslev replied in 1998: their forecasts were strikingly accurate, and the ruler was not [@andersen1998].

::: pitfall Fair needs a ruler that is right on average
Two lessons ago, one-second prices gave four times the true volatility. The range misses the night. With such a stand-in the fairest loss rewards whoever copies its mistake.
:::

::: practice How to run the contest
- Name the stand-in before the losses, and say why it is right on average.
- Rank by QLIKE. Two wild days cannot decide it alone, which they can under squared error. Print both.
- Invite cheap rivals: the average so far, yesterday, a fading average. The market's own forecast sits in [option prices](/lab/option-implied-information/#implied-premium-idea), with a premium on top.
- A smaller loss is not yet a better forecast. The difference needs a test. [Better, or lucky?](/lab/univariate-time-series-forecasting/#forecast-comparison-idea) has it.
:::

```python check
import numpy as np
from scipy.signal import lfilter
from scipy.stats import norm
import matplotlib.cbook as cbook
d = cbook.get_sample_data("goog.npz", np_load=True)["price_data"]
v = (100*np.log(d["high"]/d["low"]))**2/(4*np.log(2))
sq, n, x = (100*np.log(d["close"]/d["open"]))**2, len(v), np.log(v)
def past(k):
    s = np.cumsum(np.r_[0, x])
    return np.r_[np.full(k, np.nan), (s[k:] - s[:-k])/k]
X = np.column_stack([np.ones(n + 1), past(1), past(5), past(22)])
har = np.full(n, np.nan)
for t in range(523, n):
    b, rss, *_ = np.linalg.lstsq(X[22:t], x[22:t], rcond=None)
    har[t] = np.exp(X[t] @ b + rss[0]/(t - 22)/2)
so_far = np.r_[np.nan, np.cumsum(v)[:-1]/np.arange(1, n)]
fading = lfilter([1], [1, -.94], np.r_[v[:22].mean(), .06*v])[:-1]
T = slice(523, n)
assert n - 523 == 524
def judge(h):
    h = h[T]
    return (round(abs(sq[T] - h).mean(), 2),
            round((sq[T]/h + np.log(h)).mean(), 2))
got = [judge(h) for h in (so_far, np.r_[np.nan, v[:-1]], fading, har, har/2)]
assert got == [(3.87, 2.25), (3.68, 2.62), (3.26, 1.98), (3.33, 1.99),
               (3.03, 2.36)], got
k = np.arange(0.2, 1.6, 0.01)
far = [abs(sq[T] - f*har[T]).mean() for f in k]
q = [(sq[T]/(f*har[T]) + np.log(f*har[T])).mean() for f in k]
assert (round(k[np.argmin(far)], 2), round(k[np.argmin(q)], 2)) == (0.43, 1.06)
assert round(norm.ppf(0.75), 4) == 0.6745
assert round(norm.ppf(0.75)**2, 3) == 0.455
a, b = 0.10, 0.87
extra = (1 - (a + b)**2)/(1 - 3*a*a - 2*a*b - b*b) - 1
assert round(extra/(3*(1 + extra) - 1), 2) == 0.14
assert round(extra/(extra + 2*(1 + extra)/78), 2) == 0.93
```

=== code | financial-realised-har | Yesterday, last week, last month
skills: financial.volatility-forecasts
minutes: 12
level: advanced

Traders who watch the day, the week and the month push prices around at three speeds. Corsi turned this into the plainest of models in 2009. Regress tomorrow's volatility on three averages of it: over the last day, the last 5 and the last 22 [@corsi2009]. It is called HAR, and it holds the memory of 22 days in three numbers.

Here it works with the log of the variance, which is closer to a normal law. It forecasts Google's daytime variance, refitted every evening on the past alone. Against squared returns the fading average was a hair better. Now the range is the ruler. Who wins, and is the lead worth anything?

```python
import numpy as np
import matplotlib.pyplot as plt
import matplotlib.cbook as cbook
from scipy.signal import lfilter

d = cbook.get_sample_data("goog.npz", np_load=True)["price_data"]
# the stand-in: a day's variance from its high and its low, in % squared
v = (100*np.log(d["high"]/d["low"]))**2/(4*np.log(2))
x, n, first = np.log(v), len(v), 523

def past(k):
    # the average of x over the k days before each day
    total = np.cumsum(np.r_[0, x])
    return np.r_[np.full(k, np.nan), (total[k:] - total[:-k])/k]

X = np.column_stack([np.ones(n + 1), past(1), past(5), past(22)])
har = np.full(n, np.nan)
for t in range(first, n):
    # fit on the days before t, forecast day t
    b, rss, *_ = np.linalg.lstsq(X[22:t], x[22:t], rcond=None)
    # the mean of a lognormal: half the error variance on top
    har[t] = np.exp(X[t] @ b + rss[0]/(t - 22)/2)

rivals = {
    "the average so far": np.r_[np.nan, np.cumsum(v)[:-1]/np.arange(1, n)],
    "yesterday": np.r_[np.nan, v[:-1]],
    "a fading average":
        lfilter([1], [1, -0.94], np.r_[v[:22].mean(), 0.06*v])[:-1],
    "HAR": har,
    "HAR, halved": har/2,
}
print("weights: day {:.2f}, week {:.2f}, month {:.2f}".format(*b[1:]))
print(f"{n - first} days judged       QLIKE squared error")
for name, h in rivals.items():
    ratio = v[first:]/h[first:]
    qlike = np.mean(ratio - np.log(ratio) - 1)
    squared = np.mean((v[first:] - h[first:])**2)
    print(f"  {name:<18}{qlike:7.3f}{squared:14.1f}")

since = (d["date"][first:] - np.datetime64("2007-01-01")).astype(int)
year = 2007 + since/365.25
plt.figure(figsize=(6, 3.7))
plt.plot(year, np.sqrt(v[first:]), "o", color="C0", ms=2, alpha=0.6,
         label="from the day's range")
plt.plot(year, np.sqrt(har[first:]), color="C1",
         label="HAR, the evening before")
plt.legend()
plt.xticks([2007, 2008], ["January 2007", "January 2008"])
plt.ylabel("daytime volatility, %")
```

HAR wins, and halving it is a disaster. Both of these judges are fair. Even the bent one of the last lesson no longer prefers the half, 2.05 against 1.96. The stand-in is now the range, which is much quieter than a squared return, and a quiet ruler leaves little to bend. (HAR times 0.79 would still please that judge most.)

But look at the runner-up. The fading average has one number, set to 0.94 and never fitted. It loses by 0.008. Give that gap its standard error and $t$ is 0.6. So two years of days do not settle this contest, and an honest sentence says so. Against the average so far $t$ is 3.4. That one is settled.

One improvement follows from this module. The ruler shakes more on some days than on others. Bollerslev, Patton and Quaedvlieg lean on yesterday less when yesterday was measured badly, and report significantly better forecasts [@bollerslev2016].

```python check
assert [round(w, 2) for w in b[1:]] == [0.12, 0.46, 0.30]
def loss(h):
    ratio = v[first:]/h[first:]
    return ratio - np.log(ratio) - 1
def tstat(gap, lags=10):
    u, m = gap - gap.mean(), len(gap)
    s = u @ u/m + 2*sum((1 - k/(lags + 1))*(u[k:] @ u[:-k])/m
                        for k in range(1, lags + 1))
    return gap.mean()/np.sqrt(s/m)
near = loss(rivals["a fading average"]) - loss(har)
assert round(near.mean(), 3) == 0.008 and round(tstat(near), 1) == 0.6
assert round(tstat(loss(rivals["the average so far"]) - loss(har)), 1) == 3.4
best = min(rivals, key=lambda name: loss(rivals[name]).mean())
assert best == "HAR"
bent = lambda h: abs(v[first:] - h[first:]).mean()
assert (round(bent(har), 2), round(bent(har/2), 2)) == (1.96, 2.05)
k = np.arange(0.5, 1.2, 0.01)
assert round(k[np.argmin([bent(har*c) for c in k])], 2) == 0.79
```

=== codechallenge | financial-realised-leap | Find the leap
skills: financial.realised-variance
minutes: 12
level: advanced

One invented day in 78 five-minute returns, in per cent. Its true variance is 1.21, spread unevenly over the day, and once the price leapt.

Compute the realised variance as `rv` and the bipower variation as `bv`. Then use the smaller of two neighbours: `low` is $\frac{\pi}{\pi-2}\cdot\frac{m}{m-1}$ times the sum of $\min(|r_i|, |r_{i-1}|)^2$. Last, estimate the size of the leap as `leap`: the root of what the squares see and `low` does not.

```python starter
import numpy as np

rng = np.random.default_rng(3)
m, V = 78, 1.21
# busy at the opening and at the close, quiet at noon
clock = np.linspace(-1, 1, m)
share = (0.4 + clock**2)/np.sum(0.4 + clock**2)
r = rng.normal(size=m)*np.sqrt(V*share)
r[rng.integers(10, 68)] += 2.5

rv = ...
bv = ...
low = ...
leap = ...
```

```python tests
a, up = abs(r), m/(m - 1)
near = np.pi/2*up*np.sum(a[1:]*a[:-1])
least = np.pi/(np.pi - 2)*up*np.sum(np.minimum(a[1:], a[:-1])**2)
assert np.isclose(rv, np.sum(r**2)), "rv: the sum of the squared returns"
assert np.isclose(bv, near), "bv: neighbours multiplied, then pi/2, m/(m-1)"
assert np.isclose(low, least), "low: square the smaller of two neighbours"
assert np.isclose(leap, np.sqrt(rv - low)), "leap: the root of rv minus low"
print(f"truth {V:.2f}, squares {rv:.2f}")
print(f"products {bv:.2f}, smaller {low:.2f}")
print(f"a leap of 2.5 %, estimated {leap:.2f} %")
```

```python solution
import numpy as np

rng = np.random.default_rng(3)
m, V = 78, 1.21
clock = np.linspace(-1, 1, m)
share = (0.4 + clock**2)/np.sum(0.4 + clock**2)
r = rng.normal(size=m)*np.sqrt(V*share)
r[rng.integers(10, 68)] += 2.5

a, up = abs(r), m/(m - 1)
rv = np.sum(r**2)
bv = np.pi/2*up*np.sum(a[1:]*a[:-1])
low = np.pi/(np.pi - 2)*up*np.sum(np.minimum(a[1:], a[:-1])**2)
leap = np.sqrt(rv - low)
```

hint: Let `a = abs(r)`. Then `a[1:]` and `a[:-1]` are neighbours, one step apart.
hint: `np.pi/2*m/(m - 1)*np.sum(a[1:]*a[:-1])` is the bipower variation.
hint: `np.minimum(a[1:], a[:-1])` takes the smaller of every pair. Square it, add, and multiply by the constant.
success: The squares counted the leap, the products kept a trace of it, and the smaller neighbour never saw it.

```python check
z = np.sort(abs(np.random.default_rng(1).normal(size=(2, 1000000))), axis=0)
assert abs((z[0]**2).mean() - (np.pi - 2)/np.pi) < 0.002
```

=== numeric | financial-realised-speeds | Two speeds, one truth
skills: financial.realised-variance
minutes: 5
level: advanced

A share is watched at two speeds on the same day. With 23,400 looks its realised variance is 19.93, in squared per cent. With 78 looks it is 1.27. The hops between buying and selling have the same size at both speeds. Leave chance aside: take each sum for its expected value. What is the variance of the day without the hops, in squared per cent?

answer: 1.21
tol: 0.02
hint: Each sum is the variance of the day plus $2\omega^2$ for every look.
explain: The gap of 18.66 comes from 23,322 more looks, so each look costs 0.0008. The 78 looks cost 0.06 together, and 1.27 minus 0.06 is 1.21.

```python check
cost = (19.93 - 1.27)/(23400 - 78)
assert round(cost, 4) == 0.0008 and round(78*cost, 2) == 0.06
answer = 1.27 - 78*cost
```

=== quiz | financial-realised-year | A year of five-minute returns
skills: financial.realised-variance
minutes: 3
level: advanced

You own every five-minute return of a share for one year, some 19,656 of them. Compared with someone who has only the first and the last price of the year, what do you know better?

- [ ] Both the volatility and the average return, since you have far more data. :: The returns add up to last price over first, however many there are.
- [x] The volatility, much better. The average return, not at all. :: Squares do not cancel when you add them, and returns do.
- [ ] The average return, because the noise averages out. :: It averages out over time, not over looks. A year stays a year.
- [ ] Neither: a year is a year. :: True for the mean. The variance is another matter: its error is now about 1 %.
hint: Add up the returns and see what is left.
explain: The sum of returns telescopes to the log of last price over first. The sum of squares does not, and each piece adds news about the variance.

```python check
assert 78*252 == 19656 and round(100*(2/19656)**0.5) == 1
```

=== multi | financial-realised-fair | Which judges are fair?
skills: financial.volatility-forecasts
minutes: 4
level: advanced

The day's variance is never seen. A stand-in that is right on average, but noisy, takes its place. Somebody hands in the true variance as a forecast. Which of these judges treat it as they should? Choose every one that does.

- [x] Average squared distance between forecast and stand-in :: On average no other forecast comes closer. The stand-in enters as a straight line.
- [x] QLIKE: stand-in over forecast, plus the log of the forecast :: Its expected value depends on the stand-in through its mean alone.
- [x] Regress the stand-in on the forecast: slope one, intercept zero? :: It passes. Noise on the left goes into the error and not into the line. (Poorer forecasts can pass too, so this test does not rank.)
- [ ] Average absolute distance between forecast and stand-in :: It is lowest at the median, which lies far below the mean for a squared return.
- [ ] Average squared distance between the two square roots :: The root of a noisy square is too low on average, so a lower forecast beats the truth.
hint: Where is each judge's best forecast: at the stand-in's mean, or elsewhere?
explain: A fair judge needs the mean of the stand-in and nothing else. A root or an absolute value brings in the shape of its noise.

=== case | financial-realised-desk | The new model that wins on every page
skills: financial.volatility-forecasts, financial.realised-variance
minutes: 8
level: advanced

A risk desk wants to replace its volatility model. The report says: "The new model cuts the average error by 14 %. Both models explain little, as volatility is hard to forecast. With one-second prices we could be more exact."

| 500 days of one share | Old model | New model |
|---|---|---|
| Average absolute error against squared daily returns | 3.6 | 3.1 |
| R² against squared daily returns | 9 % | 9 % |
| QLIKE against five-minute realised variance | 0.21 | 0.52 |
| Average forecast | 3.4 | 1.8 |
| Average five-minute realised variance | 3.3 | 3.3 |

step: What do you make of the 14 %?
- [ ] It is the headline, and it settles the choice. :: Absolute error against a squared return rewards low numbers, and the new model has them.
- [ ] It is luck, because 500 days are too few to tell. :: More days would confirm it. The judge prefers the wrong answer for ever.
- [ ] It should be checked against the R² of 9 %. :: R² ignores the level: halve every forecast and it does not move.
- [x] It is the reward for forecasts that are too low. :: The new model says 1.8 on average, and 3.3 came. Under this judge that pays.
explain: Three rows tell the story together: the average forecast is half of what came, and the fair loss has more than doubled.

step: "Both models explain little." What do you answer?
- [x] That even a perfect forecast would explain little here. :: The ceiling is one over the kurtosis of the shocks. The ruler sets it, not the model.
- [ ] That an R² of 9 % is poor, and that better models exist. :: Even the true variance would explain less than a third here, and less with fat tails.
- [ ] That R² should be computed on monthly data instead. :: A longer horizon changes the question and leaves the point untouched.
explain: Judge both against the five-minute sums before you call either of them poor.

step: The desk now buys one-second prices for its shares of 20 dollars. What will the sums show?
- [ ] The same volatility, with a tiny error. :: The error of chance shrinks. The hops between buying and selling do not.
- [x] A volatility that is far too high. :: With 23,400 looks the hops outweigh the moves of the price. The sum mostly measures the gap between buying and selling.
- [ ] A lower volatility, because the noise averages out. :: Each hop is squared before it is added, so nothing averages out.
explain: A gap of two cents on 20 dollars is a hop of 0.05 %. Squared, doubled and added 23,400 times, that alone is a volatility of 11 % a day.

step: What do you recommend?
- [ ] Take the new model, and multiply its forecasts by 1.8. :: It may even work. But then the contest starts again, on days that were not used to find 1.8.
- [ ] Average the two models, as averages often win. :: They often do, but not when one of them is wrong by half.
- [x] Keep the old model, and test the gap in QLIKE. :: Against five-minute sums. The judge is fair, the stand-in is nearly right on average, and chance gets its say.
explain: Write: "Against five-minute realised variance the old model has the lower QLIKE, 0.21 against 0.52. The new model's gain in absolute error comes from forecasts that are too low by half."

```python check
import numpy as np
assert round(100*(1 - 3.1/3.6)) == 14
hop = 100*0.01/20
assert abs(hop - 0.05) < 1e-12
assert round(np.sqrt(2*23400*hop**2)) == 11
```
