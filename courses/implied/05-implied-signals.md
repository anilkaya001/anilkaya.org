---
course: implied
module: implied-signals
title: 5 · Does the flow know tomorrow
summary: Option trades have foretold shares, in a record that was not public. Five gates for a signal, the one thing that options know well, and what a page of flows cannot prove.
---

=== read | implied-signals-evidence | Two records of the same trades
skills: implied.signal-testing
minutes: 11
level: advanced

Pan and Poteshman study one exchange from 1990 to 2001, and they have its private file. It says which options were bought to open a new position. For each share and each day they compute one ratio: puts bought over puts and calls bought.

Shares with the lowest ratios beat shares with the highest by more than 40 basis points the next day, which is 0.4 %. Over the week it is more than 1 % [@pan2006]. That is enormous. Somebody who opens a position in options knows something.

Then they compute the ratio again, from what everybody can see. They take prints and quotes and sign the trades with a rule. Now the shares follow for one or two days, and after that the prices turn back. With both ratios in one regression the public one foretells nothing at all. And for options on indices even the private file shows no foreknowledge.

**There is knowledge in option trades. It stood in the part of the record that was not public.** Keep that sentence for every page that shows you the other part. Exchanges sell such a file today, with openings and closings apart. What is left in it since everybody can buy it, a study of 1990 to 2001 cannot say.

Others looked elsewhere. The first three of these studies use numbers that anybody can read, and the fourth has signed trades again.

| Study | Signal | What the shares did next |
|---|---|---|
| Xing, Zhang and Zhao, 1996 to 2005 | a steep smile | steepest behind flattest by 10.9 % a year [@xing2010] |
| Cremers and Weinbaum | calls dearer than puts at one strike | 50 basis points a week, less in later years [@cremers2010] |
| Johnson and So | much option volume for the share volume | highest tenth behind lowest by 0.34 % a week [@johnson2012] |
| Ge, Lin and Pearson | the kind of trade | calls bought to open say most [@ge2016] |

All of these are statements about hundreds of shares taken together. How much is such a thing worth? The answer fits into two formulas.

::: statement What a small correlation is worth
Every week $N$ shares have a signal $z$, standard normal across the shares, and next week's return with spread $\sigma$. The two have the correlation $c$, and the rest of the returns is independent from share to share. Hold every share in proportion to its $z$, one dollar long and one dollar short in all. For many shares the portfolio earns on average

$$ {#eq:gross}
\sqrt{2\pi}\;c\,\sigma \quad\text{a week,}
$$

and over $W$ weeks its t statistic is close to

$$ {#eq:seen}
c\,\sqrt{N\,W}.
$$
:::

::: proof Two averages
The weights are $w_i = 2z_i/\sum_j \abs{z_j}$. For many shares $\sum_i z_i r_i$ is close to $N c\,\sigma$. And $\sum_j\abs{z_j}$ is close to $N\sqrt{2/\pi}$, the mean size of a normal draw. The ratio is $2c\sigma\sqrt{\pi/2} = \sqrt{2\pi}\,c\,\sigma$.

The spread of the week's result is $2\sigma\sqrt{\sum z_i^2}\big/\sum\abs{z_j}$, which is close to $\sqrt{2\pi}\,\sigma/\sqrt N$. Mean over spread is $c\sqrt N$ for one week and $c\sqrt{NW}$ for $W$.
:::

::: example A correlation of 0.025
Shares move by 5 % a week. A signal with $c = 0.025$ explains 0.06 % of that variance, and in a scatter plot nobody would see it. On 300 shares it earns 31 basis points a week, some 16 % a year. After ten years its t statistic is 9.9. Real shares move in groups, so a real t statistic is lower.
:::

So the question is not whether a small correlation exists. With enough shares everything that exists is significant. The question is what is left of it, and for whom.

::: pitfall Same trades, other record
"It has been shown that option flow predicts returns" is true and incomplete. It was shown with a file that names openings and buyers. If your record has neither, quote the result for the record that looks like yours: a day or two, and back.
:::

::: practice Four questions to a study
- Which record did it use, and could you have bought it that evening?
- How many signals were tried before this one was printed?
- What did the shares cost to trade, and to borrow?
- What happened after the last year of the sample?
:::

::: aside Why options at all
Easley, O'Hara and Srinivas let informed traders choose between the share and its options, and show when they take the options [@easley1998]. Before some events they do. Of 1,859 takeovers in the United States, about a quarter had unusual option volume in the target before the news [@augustin2019].
:::

```python check
import numpy as np
c, sigma, N, W = 0.025, 0.05, 300, 520
gross = np.sqrt(2*np.pi)*c*sigma
assert round(1e4*gross) == 31 and round(52*gross, 2) == 0.16
assert round(c*np.sqrt(N*W), 1) == 9.9 and round(100*c*c, 2) == 0.06
rng = np.random.default_rng(1)
z = rng.normal(size=(20000, N))
r = sigma*(c*z + np.sqrt(1 - c*c)*rng.normal(size=z.shape))
x = 2*(z*r).sum(axis=1)/abs(z).sum(axis=1)
assert abs(x.mean() - gross) < 2e-4
assert abs(x.std() - np.sqrt(2*np.pi)*sigma/np.sqrt(N)) < 2e-4
```

=== interactive | implied-signals-dial | How long must a signal live
skills: implied.signal-testing
minutes: 6
level: advanced
param: skill | Correlation with next week's return | 0 to 0.05 by 0.005 | 0.025
param: life | Share of the signal left a week later | 0 to 0.98 by 0.02 | 0
param: cost | Cost of a trade, basis points a dollar | 0 to 30 by 5 | 15

Three hundred shares and ten years of weeks. The quiet line adds up what the signal earns, the other line what is left after trading.

Move the second slider from one end to the other. One line hardly notices, the other one turns round. At which life does the signal begin to pay for itself?

```python
import numpy as np
import matplotlib.pyplot as plt

skill, life, cost = {{skill}}, {{life}}, {{cost}}/1e4
shares, weeks, spread = 300, 520, 0.05
rng = np.random.default_rng(3)

z, held = rng.normal(size=shares), np.zeros(shares)
gross, paid = np.zeros(weeks), np.zeros(weeks)
for week in range(weeks):
    w = z - z.mean()
    # a dollar long and a dollar short
    w = 2*w/abs(w).sum()
    r = spread*(skill*z + rng.normal(size=shares))
    gross[week], paid[week] = w @ r, cost*abs(w - held).sum()
    held = w
    z = life*z + np.sqrt(1 - life**2)*rng.normal(size=shares)

net, years = gross - paid, np.arange(weeks)/52
print("a week, in basis points:")
print(f"earned {1e4*gross.mean():z.0f}, "
      f"paid {1e4*paid.mean():.0f}, left {1e4*net.mean():z.0f}")
print(f"t statistic {gross.mean()/gross.std()*np.sqrt(weeks):z.1f}, "
      f"after costs {net.mean()/net.std()*np.sqrt(weeks):z.1f}")

plt.figure(figsize=(6, 3.7))
plt.axhline(0, color="C3", lw=0.8)
plt.plot(years, gross.cumsum(), color="C3", label="before costs")
plt.plot(years, net.cumsum(), color="C0", label="after costs")
plt.xlabel("years")
plt.ylabel("gain, dollars a dollar long")
plt.legend()
```

The signal is equally right at every setting of that slider. What changes is how often you have to act on it. With these costs it begins to pay when nearly half of it is left a week later.

```python check
even = lambda left: 2/np.sqrt(np.pi)*0.0015/0.05*np.sqrt(1 - left)
assert even(0.46) < 0.025 < even(0.44)
```

=== read | implied-signals-cost | True, and worth nothing
skills: implied.signal-testing
minutes: 9
level: advanced

Two signals are equally good. Both have a correlation of 0.025 with next week's return, and both earn 31 basis points a week before costs. The first is new every week. Of the second, 95 % is left a week later.

A dollar traded costs 15 basis points. The first signal then loses 11 basis points a week, and the second earns 22.

::: statement What trading takes away
Let $\rho$ be the correlation of a signal with itself one week earlier. The portfolio of the [first lesson](/lab/option-implied-information/#implied-signals-evidence) trades on average

$$ {#eq:turn}
2\sqrt{2\,(1 - \rho)}
$$

dollars a week. If each dollar traded costs $k$, the portfolio earns more than it pays only when

$$ {#eq:even}
c > \frac{2}{\sqrt\pi}\,\frac{k}{\sigma}\,\sqrt{1-\rho}\,, \qquad \frac{2}{\sqrt\pi} = 1.13 .
$$
:::

::: proof A normal difference
With many shares $\sum_j\abs{z_j}$ is $N\sqrt{2/\pi}$ in every week, so the trades sum to $2\sum_i\abs{z_{i,t} - z_{i,t-1}}$ over that number. The difference of the two signals is normal with variance $2(1-\rho)$. Its mean size is $\sqrt{2/\pi}\,\sqrt{2(1-\rho)}$. The factors $\sqrt{2/\pi}$ cancel and [eq:turn] remains.

The portfolio pays for itself when $\sqrt{2\pi}\,c\,\sigma > 2k\sqrt{2(1-\rho)}$. Solve for $c$.
:::

Everything that matters stands in [eq:even]. Skill has to beat cost over spread, times the root of what is lost each week.

Here is what that asks of a signal when shares move by 5 % a week and a dollar traded costs 15 basis points.

| Left after a week | 0 % | 50 % | 80 % | 90 % | 95 % |
|---|---|---|---|---|---|
| Dollars traded a week | 2.83 | 2.00 | 1.26 | 0.89 | 0.63 |
| Correlation needed | 0.034 | 0.024 | 0.015 | 0.011 | 0.008 |

Turned into correlations by the formula of the first lesson, the findings in its table lie between 0.01 and 0.04. At that strength it is the life of a signal that decides.

::: example The two signals
The fast one trades 2.83 dollars a week and pays 42 basis points. It would need a correlation of 0.034 to break even. The slow one trades 0.63 dollars and pays 9.5. For it 0.008 is enough. As a forecast the fast signal is as good as the slow one. It just cannot be used.
:::

Novy-Marx and Velikov did this sum for well-known signals of the share market. Most of those that turn over less than half of their holdings a month survive, if they are built to save costs. Few of the faster ones do. The best cure they find is to be stricter about what enters the portfolio than about what may stay [@novymarx2016].

::: pitfall Bought at a price at which nobody sold
Tests are often run at closing prices or at the middle of the quote. You pay the ask. For a signal that lives a day, half the distance from bid to ask, paid each way, can be more than all it earns. Ask this of the option flow of an afternoon before you ask anything else.
:::

::: practice Before the t statistic
- Compute how much of today's list is still on it a week from now. That is $\rho$, near enough.
- Put it into [eq:even] with a cost you have really paid. If the correlation you need is above 0.05, stop there.
- A signal that is too fast to trade can still tell you *when* to make a trade that you have to make anyway.
:::

```python check
import numpy as np
turn = lambda rho: 2*np.sqrt(2*(1 - rho))
gross = 1e4*np.sqrt(2*np.pi)*0.025*0.05
even = lambda rho: 2/np.sqrt(np.pi)*0.0015/0.05*np.sqrt(1 - rho)
assert round(2/np.sqrt(np.pi), 2) == 1.13
assert round(turn(0), 2) == 2.83 and round(turn(0.95), 2) == 0.63
assert round(15*turn(0)) == 42 and round(15*turn(0.95), 1) == 9.5
assert round(gross - 15*turn(0)) == -11 and round(gross - 15*turn(0.95)) == 22
life = np.array([0, 0.5, 0.8, 0.9, 0.95])
assert list(np.round(turn(life), 2)) == [2.83, 2.0, 1.26, 0.89, 0.63]
need = [0.034, 0.024, 0.015, 0.011, 0.008]
assert list(np.round(even(life), 3)) == need
found = 1e-4*np.array([50, 34, 21])/0.05
assert round(found.max()/np.sqrt(2*np.pi), 2) == 0.04
assert round(found.min()/3.51, 2) == 0.01     # tenths against tenths
rng = np.random.default_rng(2)
z = rng.normal(size=(400, 3000))
y = 0.95*z + np.sqrt(1 - 0.95**2)*rng.normal(size=z.shape)
w = lambda x: 2*x/abs(x).sum(axis=1, keepdims=True)
assert abs(abs(w(y) - w(z)).sum(axis=1).mean() - turn(0.95)) < 0.01
```

=== code | implied-signals-forty | Forty signals, five gates
skills: implied.signal-testing
minutes: 12
level: advanced

An invented market of 300 shares over ten years, and forty signals for next week's returns. Thirty-six are chance. Four have a story, and all four stories are true at the start. The first signal is right and new every week. The second is right and lasts. The third is the volatility of calls less that of puts. The fourth was right for five years, and then too many people knew it.

The gates are what this course has taught you to ask for. A signal must be there, also after forty tries. It must still be there in later years. And something must be left after the costs of trading, and after the rent of the shares.

Write down how many you expect behind each gate. Then run it.

```python
import numpy as np
import matplotlib.pyplot as plt

rng = np.random.default_rng(1)
tries, weeks, names, cost = 40, 520, 300, 0.0015
half = weeks//2
draw = lambda *size: rng.standard_normal(size, dtype=np.float32)

# "keep" says how much of a signal is left a week later
keep = rng.choice([0, 0.5, 0.9, 0.95], size=(tries, 1)).astype("f")
keep[:4, 0] = 0, 0.95, 0.98, 0.9
z = draw(weeks, tries, names)
for t in range(1, weeks):
    z[t] = keep*z[t - 1] + np.sqrt(1 - keep**2)*z[t]

# one share in ten is dear to borrow, and the third signal shows it
rent = (0.003 + 0.35*np.maximum(z[:, 2] - 1.28, 0))/52
early = np.arange(weeks)[:, None] < half
r = 0.05*draw(weeks, names) - rent
r = r + 0.05*0.025*(z[:, 0] + z[:, 1] + early*z[:, 3])
z[:, 2] = -rent

# a dollar long and a dollar short, in proportion to the signal
z -= z.mean(axis=2, keepdims=True)
w = 2*z/abs(z).sum(axis=2, keepdims=True)
gross = np.einsum("tjn,tn->tj", w, r)
trades = np.full((weeks, tries), 2*cost)
trades[1:] = cost*abs(w[1:] - w[:-1]).sum(axis=2)

def tstat(x):
    return x.mean(axis=0)/x.std(axis=0)*np.sqrt(len(x))

# the first half chooses the direction, the second half is the test
first = tstat(gross[:half])
side = np.sign(first).astype("f")
short = np.maximum(-side[:, None]*w[half:], 0)
bill = np.einsum("tjn,tn->tj", short, rent[half:])
later = side*gross[half:]
net = later - trades[half:]
last = tstat(net - bill)

gates = {"found in the first half": abs(first) > 1.96,
         "after forty tries": abs(first) > 3.23,
         "still there in the second half": tstat(later) > 1.96,
         "after the costs of trading": tstat(net) > 1.96,
         "after the rent of the shares": last > 1.96}
left = np.ones(tries, bool)
for name, gate in gates.items():
    left = left & gate
    print(f"{name}: {left.sum()}")

plt.figure(figsize=(6, 3.7))
plt.axhline(1.96, color="C3", lw=0.8)
plt.axvline(3.23, color="C3", lw=0.8)
plt.plot(abs(first[4:]), last[4:], "o", color="C3", label="chance")
plt.plot(abs(first[:4]), last[:4], "o", color="C2", label="a true story")
plt.plot(abs(first[left]), last[left], "o", color="C0", label="left")
plt.xlabel("t statistic, first half")
plt.ylabel("t statistic, second half, all paid")
plt.legend()
```

Six signals pass the first gate. Two of them are chance, which is what 5 % of 36 allow. The second gate asks for 3.23, because forty tries at 5 % leave one in 800 for each. Harvey, Liu and Zhu ask for more than 3.0 from any new claim of this kind [@harvey2016]. The four stories pass. Then the known one is gone, and the fast one drowns in its costs. The third pays all it earned to the people who lent the shares. One is left, the slow one.

This is not the luck of one seed. In 1,000 such markets the slow signal stood there alone in 98 of 100. In five or six of 100 a signal of pure chance came through the second gate as well, which is about what that gate promises. The third let one of them through, in all 1,000.

The second gate is taught in [Twenty tests and no effect](/lab/statistical-foundations-simulation-asymptotics/#foundations-testing-many). The third is the idea of [How to predict pure chance](/lab/univariate-time-series-forecasting/#forecast-evaluation-guide). What a search over a thousand rules brings to light is shown in [The best of a thousand fools](/lab/financial-econometrics-risk-factor-models/#financial-factors-backtests-guide).

The gates also throw truths away. With a correlation of 0.01 the same signal would reach a t statistic of 2.8 in the first half and die at the second gate. "Nothing left" does not mean "nothing there".

```python check
assert [int(v) for v in np.flatnonzero(left)] == [1]
count, seen = np.ones(tries, bool), []
for gate in gates.values():
    count = count & gate
    seen.append(int(count.sum()))
assert seen == [6, 4, 3, 2, 1], seen
hire = [abs(first[2]), tstat(later)[2], tstat(net)[2], last[2]]
assert [round(float(v), 1) for v in hire] == [7.1, 6.9, 6.2, -1.9], hire
assert round(0.01*np.sqrt(names*half), 1) == 2.8
```

=== read | implied-signals-rent | The forecast that was a bill
skills: implied.signal-rent
minutes: 10
level: advanced
figure: implied/gates

One signal of the last stage had a t statistic of 7.1 in the first half and of 6.9 in the second. After the costs of trading it still had 6.2. At the last gate −1.9 was left. It was the volatility of calls less the volatility of puts at the same strike, the signal of Cremers and Weinbaum.

You have seen this gap before. In [module 1](/lab/option-implied-information/#implied-volatility-parity) the call and the put on SYB202 disagreed by 15 points. Nobody had an opinion. The share cost 12 % a year to borrow, and the textbook forward had left that out.

::: statement A gap between volatilities is a rent
A share pays no dividend and costs the rate $f$ a year to borrow, so its forward is $F = Se^{(r-f)T}$. An analyst uses $F_0 = Se^{rT}$ instead. At the strike $K = F_0$ the volatilities found for the call and for the put then differ by

$$ {#eq:gap}
\sigma_{\text{call}} - \sigma_{\text{put}} \approx -\sqrt{2\pi T}\; f .
$$
:::

::: proof Parity twice
Let $C$ and $P$ be the prices, over $D$. Both come from the true forward, so $C - P = F - K$. With the wrong forward and one common volatility, Black's formula would give the pair $c_0 - p_0 = F_0 - K$. So the analyst has to raise the put's volatility and lower the call's until together they make up the difference $F_0 - F$.

At the money a price changes by $F_0\sqrt T\,\phi(0) = F_0\sqrt{T/2\pi}$ for each unit of volatility. Hence $\sigma_{\text{call}} - \sigma_{\text{put}} \approx -(F_0 - F)\big/\big(F_0\sqrt{T/2\pi}\big)$. And $(F_0 - F)/F_0 = 1 - e^{-fT}$ is close to $fT$.
:::

::: example Twelve per cent for three months
With $f = 12\,\%$ and $T = 0.25$ the formula says −15.0 points, as in module 1. With $f = 3\,\%$ and one month it says −2.2 points. Such a gap is easily taken for an opinion.
:::

## Why the forecast comes true

An owner of the share can lend it and earn $f$. If the share is fairly priced for such an owner, its price must grow by $f$ less than others do. So shares whose calls look cheap do trail the rest. The signal is right.

But whoever wants to earn it must sell the share short. For that they have to borrow it, and the lender wants $f$. The forecast is a bill, and the one who acts on it receives the bill.

Muravyev, Pearson and Pollet derive the link between the gap and the fee. When shares with high fees are left out, the gap and the tilt of the smile lose at least two thirds of their predictive power. Other signals from implied volatilities behave alike [@muravyev2025]. Cremers and Weinbaum had checked rebate rates in 2010 and did not find that shares hard to borrow drove their result [@cremers2010]. The two papers disagree about how much of the signal is rent. That it has to be checked first is common ground.

The same authors did the sum for 162 published signals of the share market. The average portfolio earned 0.14 % a month before borrowing fees, and −0.01 % after them. Without the shares and days with high fees, 12 % of all, it earned nothing to begin with [@muravyev2025fees].

::: pitfall Half of the portfolio is a loan
A result for "long minus short" is a result for somebody who could borrow every share on the short side, at once and for nothing. Often most of the profit sits exactly there, in the few shares that cannot be had.
:::

::: practice Take the bill out first
- Read the forward out of the pair, as in module 1. The gap to the textbook is the rent.
- Compute call and put volatilities with *that* forward. What still differs is worth a thought.
- Split the result into the long side and the short side, and into cheap and dear shares. A profit that lives in one corner belongs to its landlord.
:::

::: aside When two papers find opposite signs
Does a law with a long left tail in the option prices announce high returns or low ones? Conrad, Dittmar and Ghysels find that more negative skewness goes with higher returns later [@conrad2013]. Stilger, Kostakis and Poon find lower returns, and find them in shares that are dear and hard to sell short [@stilger2017]. The horizon, the shares and the measure differ. Whoever quotes one of the two should quote both.
:::

```python check
import numpy as np
from scipy.optimize import brentq
from scipy.special import ndtr
gap = lambda f, T: -100*np.sqrt(2*np.pi*T)*f
assert round(gap(0.12, 0.25), 1) == -15.0
assert round(gap(0.03, 1/12), 1) == -2.2
def black(F, K, v, sign):
    d = np.log(F/K)/v + v/2
    return sign*(F*ndtr(sign*d) - K*ndtr(sign*(d - v)))
for f, T, s in ((0.12, 0.25, 0.342), (0.03, 1/12, 0.35)):
    F0 = 100*np.exp(0.04*T)
    F, v = F0*np.exp(-f*T), s*T**0.5
    seen = [brentq(lambda x: black(F0, F0, x, a) - black(F, F0, v, a),
                   1e-6, 3)/T**0.5 for a in (1, -1)]
    assert abs(100*(seen[0] - seen[1]) - gap(f, T)) < 0.4
```

=== codechallenge | implied-signals-gate | What is left of a signal
skills: implied.signal-testing, implied.signal-rent
minutes: 14
level: advanced

Two signals on 200 shares over 400 weeks. `slow` is a forecast that lasts. `gap` is the volatility of calls less that of puts. Both look splendid before anybody pays. Write `result`: the weekly gain of the portfolio after trading costs, and after the rent on every dollar that is short.

```python starter
import numpy as np

rng = np.random.default_rng(6)
weeks, names, cost = 400, 200, 0.0015
slow = rng.normal(size=(weeks, names))
for t in range(1, weeks):
    slow[t] = 0.95*slow[t - 1] + np.sqrt(1 - 0.95**2)*slow[t]
# the rent of a week: twenty shares are dear to borrow
rent = np.where(np.arange(names) < 20, 0.30, 0.003)/52
r = 0.05*(0.03*slow + rng.normal(size=(weeks, names))) - rent
gap = -52*rent + 0.01*rng.normal(size=(weeks, names))

def weights(z):
    # a dollar long and a dollar short in all, each week
    z = z - z.mean(axis=1, keepdims=True)
    return 2*z/abs(z).sum(axis=1, keepdims=True)

def result(z):
    w = weights(z)
    before = np.vstack([np.zeros(names), w[:-1]])
    # the weekly sum of weight times return
    earned = ...
    # the weekly sum of the sizes of the trades
    traded = ...
    # the dollars short in each share, never negative
    short = ...
    return earned, earned - cost*traded - (short*rent).sum(axis=1)

def tstat(x):
    return x.mean()/x.std()*np.sqrt(len(x))
```

```python tests
for name, z in (("slow", slow), ("gap", gap)):
    w = weights(z)
    e = (w*r).sum(axis=1)
    d = abs(np.diff(w, axis=0, prepend=np.zeros((1, names)))).sum(axis=1)
    bill = (np.maximum(-w, 0)*rent).sum(axis=1)
    earned, left = result(z)
    assert np.shape(earned) == (weeks,), "earned: one number a week"
    assert np.allclose(earned, e), "earned: sum of w*r over the shares"
    assert np.allclose(left, e - 0.0015*d - bill), "traded or short is off"
    print(f"{name}: t {tstat(earned):.1f} before, "
          f"{tstat(left):.1f} after all is paid")
```

```python solution
import numpy as np

rng = np.random.default_rng(6)
weeks, names, cost = 400, 200, 0.0015
slow = rng.normal(size=(weeks, names))
for t in range(1, weeks):
    slow[t] = 0.95*slow[t - 1] + np.sqrt(1 - 0.95**2)*slow[t]
rent = np.where(np.arange(names) < 20, 0.30, 0.003)/52
r = 0.05*(0.03*slow + rng.normal(size=(weeks, names))) - rent
gap = -52*rent + 0.01*rng.normal(size=(weeks, names))

def weights(z):
    z = z - z.mean(axis=1, keepdims=True)
    return 2*z/abs(z).sum(axis=1, keepdims=True)

def result(z):
    w = weights(z)
    before = np.vstack([np.zeros(names), w[:-1]])
    earned = (w*r).sum(axis=1)
    traded = abs(w - before).sum(axis=1)
    short = np.maximum(-w, 0)
    return earned, earned - cost*traded - (short*rent).sum(axis=1)

def tstat(x):
    return x.mean()/x.std()*np.sqrt(len(x))
```

hint: `(w*r).sum(axis=1)` adds over the shares and leaves one number a week.
hint: A trade is this week's weight less last week's: `w - before`. Its size is what costs.
hint: A short position has a negative weight. `np.maximum(-w, 0)` turns it into dollars.
success: The one forecast is still there. The other was the price list of the lenders.

=== read | implied-signals-size | They know how much
skills: implied.signal-testing, implied.variance-premium
minutes: 11
level: advanced

So far the options have foretold little that anybody could keep. Ask them something else. Not *which way*, but **how much**.

In 1993 Canina and Figlewski asked this of options on the S&P 100. The volatility in the prices, they reported, had virtually no correlation with the volatility that followed [@canina1993]. In 1998 Christensen and Prabhala asked again, about the same index. Now the prices beat past volatility, and in some of the regressions left it nothing to add [@christensen1998].

One index, two answers. The second study names its reasons. It has a longer record, no two of its months overlap, and around the crash of October 1987 the relation changed.

Another trap waits in every record, however long. A regression can find that the past month knows something the prices do not, although the prices know everything. For the number you put in is not the forecast in the price. It is *your reading* of it. A wide quote, a closing price from another minute, a dividend guessed wrong: all of it ends up in the volatility that you compute.

::: statement Blur the price, and the past looks clever
Let $z$ be the forecast in the option prices, with variance $\sigma_z^2$ over the months. What comes is $y = z + e$. You have two readings of $z$: the price gives $p = z + u$, and the month just past gives $q = z + v$. All three errors are independent of $z$ and of each other. The variance of $u$ is $U$ and that of $v$ is $V$. Constants are left out. Then a regression of $y$ on both gives, with many months, the weights

$$ {#eq:blur}
\begin{aligned}
\beta_p &= \frac{\sigma_z^2 V}{\sigma_z^2(U + V) + UV}, \\
\beta_q &= \frac{\sigma_z^2 U}{\sigma_z^2(U + V) + UV}.
\end{aligned}
$$

Now read the price a second time, $p' = z + u'$, with an error independent of all the others. With $p'$ and $q$ as instruments for $p$ and $q$ the weights are 1 and 0.
:::

The past holds nothing here that the price does not hold. It gets a weight all the same, and the weight grows with the error in your reading *of the price*.

::: proof Two readings, one inverse
**The weights.** The variances of $p$ and $q$ are $\sigma_z^2 + U$ and $\sigma_z^2 + V$, and their covariance is $\sigma_z^2$. So the determinant of their covariance matrix is $\sigma_z^2(U + V) + UV$. Each has the covariance $\sigma_z^2$ with $y$. Multiply by the inverse. For $p$ the numerator is $\sigma_z^2(\sigma_z^2 + V) - \sigma_z^4 = \sigma_z^2V$, and for $q$ it is $\sigma_z^2U$.

**The second reading.** With the weights 1 and 0 what is left over is $y - p = e - u$. It has no covariance with $p'$ and none with $q$, which is all that instruments ask for. No other weights do it, because the covariances of $(p', q)$ with $(p, q)$ form a matrix with determinant $\sigma_z^2V$, and that is not zero.
:::

::: example An error of an eighth
Measure everything in logarithms of the variance. Let the forecasts vary with $\sigma_z^2 = 0.34$, the error of the price with $U = 0.06$ and that of the past month with $V = 0.20$. A volatility of 32 % is then typically read as 28 or as 36. The regression gives the price 0.68 and the past month 0.20.
:::

## How much, and which way

The next stage builds a market with these numbers. There the price explains 55 % of the variance of what comes, in logarithms, and a perfect reading would explain 64 %. Compare that with the best signal of this module. It had a correlation of 0.025, so it explained 0.06 % of the variance of next week's returns.

**Options know how much. They hardly know which way.**

Jiang and Tian replaced Black's formula by the strip of [module 3](/lab/option-implied-information/#implied-premium-variance). For the S&P 500 it holds all that the older implied volatility and the past month know [@jiang2005].

::: pitfall Too high is not ignorant
In the next stage the price stands above what comes in three months of four. That is the premium of [module 3](/lab/option-implied-information/#implied-premium-record), and it costs the forecast nothing: a regression takes a constant off. A premium that comes and goes is another matter. It sits in both readings of the price, and no second reading unmasks it.
:::

::: practice Two questions, two regressions
- **How much will the share move?** Use all you have, the past month too. Here its weight is honest, because it corrects your reading.
- **Has the market overlooked the past?** Read the price twice, from every other strike and from the rest. Let one reading be the [instrument](/lab/instrumental-variables-2sls/#iv2sls-instruments-01) of the other.
- Take one pair a month. With a new pair every day, neighbours share twenty of their twenty-one days, and 5,000 rows hold 240 months.
- How to rank such forecasts fairly is taught in [The forecaster who halves everything](/lab/financial-econometrics-risk-factor-models/#financial-realised-judge).
:::

```python check
import numpy as np
s, U, V = 0.34, 0.06, 0.20
both = s*(U + V) + U*V
assert round(s*V/both, 2) == 0.68 and round(s*U/both, 2) == 0.20
rng = np.random.default_rng(4)
n = 1000000
z = s**0.5*rng.normal(size=n)
p, again = z + U**0.5*rng.normal(size=(2, n))
q, y = z + V**0.5*rng.normal(size=n), z + 0.4*rng.normal(size=n)
X, Z = np.c_[p, q], np.c_[again, q]
b = np.linalg.solve(X.T @ X, X.T @ y)
c = np.linalg.solve(Z.T @ X, Z.T @ y)
assert np.allclose(b, [s*V/both, s*U/both], atol=0.005), b
assert np.allclose(c, [1, 0], atol=0.01), c
low, high = 32*np.exp(np.array([-1, 1])*U**0.5/2)
assert (round(low), round(high)) == (28, 36)
assert round(100*0.025**2, 2) == 0.06 and round(5000/21) == 238
```

=== code | implied-signals-halves | The past, and a blurred price
skills: implied.signal-testing
minutes: 11
level: advanced

Twenty years of SYC303, whose shaking comes and goes. Its options are priced with the best forecast that anybody could make, and a quarter is added. Nothing that the past month knows is missing in them. But you read them with an error, twice, once from each half of the strikes.

By the last lesson the past month will get a weight near 0.20, which it does not deserve. Before you run it, guess: are twenty years enough to call that weight significant?

```python
import numpy as np
import matplotlib.pyplot as plt

rng = np.random.default_rng(382)
months, days, blur = 240, 21, 0.25
keep, wide = 0.5**(1/40), 0.7

# the log of the variance; after 40 days half of any excitement is gone
n = (months + 1)*days
x = np.empty(n)
x[0] = wide*rng.normal()
shock = wide*np.sqrt(1 - keep**2)*rng.normal(size=n)
for t in range(1, n):
    x[t] = keep*x[t - 1] + shock[t]
r = 0.32*np.exp(x/2)*rng.normal(size=n)/np.sqrt(252)

# what came in each month, as the log of a variance a year
came = np.log(252*(r**2).reshape(-1, days).mean(axis=1))

# the best forecast on the first day of the month
s = np.arange(days)
centre = np.outer(x[::days], keep**s) + wide**2*(1 - keep**(2*s))/2
best = np.log(0.32**2*np.exp(centre).mean(axis=1))
# the price adds a quarter; two readings, each with its own error
half, other = best + 0.25 + blur*rng.normal(size=(2, months + 1))

y, past, half, other = came[1:], came[:-1], half[1:], other[1:]

def weights(y, X, Z):
    # Z are the instruments for X; with Z = X it is least squares
    X, Z = [np.column_stack([np.ones(len(y)), *v]) for v in (X, Z)]
    A = np.linalg.inv(Z.T @ X)
    b = A @ Z.T @ y
    e = y - X @ b
    V = A @ (Z.T*e**2) @ Z @ A.T
    return b[1:], b[1:]/np.sqrt(np.diag(V))[1:]

share = lambda a: np.corrcoef(a, y)[0, 1]**2
print(f"explained by the price {share(half):.0%}")
print(f"explained by the past month {share(past):.0%}")
print("weight (t)          price         past")
for name, Z in (("least squares", (half, past)),
                ("instrument", (other, past))):
    b, t = weights(y, (half, past), Z)
    print(f"{name:13} {b[0]:5.2f} ({t[0]:4.1f}) "
          f"{b[1]:5.2f} ({t[1]:4.1f})")

plt.figure(figsize=(6, 3.7))
plt.plot([8, 105], [8, 105], color="C3", lw=0.8)
plt.plot(100*np.exp(half/2), 100*np.exp(y/2), "o", color="C0", ms=3)
plt.xlabel("volatility in the price on the first day, %")
plt.ylabel("volatility that came, %")
```

Least squares gives the past month a weight of 0.20 with a t statistic of 3.5. Whoever prints that table will write that the option market overlooks the past. It does not. In the code `best` knows everything there is to know, and the price is `best` and a quarter.

With the other half as instrument the weight of the past is −0.01, and that of the price 0.98.

It was not the seed. In 4,000 such markets least squares called the past significant in 89 of 100, and the instrument in 5. Five of a hundred is what a test at 5 % promises.

Most dots lie below the line. That is the premium, and it did no harm.

```python check
b, t = weights(y, (half, past), (half, past))
c, w = weights(y, (half, past), (other, past))
assert [round(float(v), 2) for v in (*b, *c)] == [0.67, 0.20, 0.98, -0.01]
assert round(float(t[1]), 1) == 3.5 and abs(w[1]) < 0.3
assert round(100*share(half)) == 55 and round(100*share(past)) == 40
assert 0.7 < (half > y).mean() < 0.8 and 0.6 < share(best[1:]) < 0.68
found, seeds = np.zeros(2), 60
for seed in range(1000, 1000 + seeds):
    g = np.random.default_rng(seed)
    v = np.empty(n)
    v[0], jolt = wide*g.normal(), g.normal(size=n)*wide
    for d in range(1, n):
        v[d] = keep*v[d - 1] + np.sqrt(1 - keep**2)*jolt[d]
    q = 0.32*np.exp(v/2)*g.normal(size=n)/np.sqrt(252)
    q = np.log(252*(q**2).reshape(-1, days).mean(axis=1))
    m = np.outer(v[::days], keep**s) + wide**2*(1 - keep**(2*s))/2
    m = np.log(0.32**2*np.exp(m).mean(axis=1))
    one, two = m + blur*g.normal(size=(2, months + 1))
    A, B, y1 = (one[1:], q[:-1]), (two[1:], q[:-1]), q[1:]
    found += [abs(weights(y1, A, Z)[1][1]) > 1.96 for Z in (A, B)]
assert abs(found[0]/seeds - 0.89) < 0.13 and found[1]/seeds < 0.16, found
```

=== numeric | implied-signals-pay | Does it pay
skills: implied.signal-testing
minutes: 4
level: advanced

A signal has a correlation of 0.02 with next week's returns. The shares move by 4 % a week. Of the signal 80 % is left a week later. A dollar traded costs 10 basis points. How many basis points a week are left, for a dollar long and a dollar short?

answer: 7.4
tol: 0.5
unit: basis points
hint: Before costs it earns √(2π) times correlation times spread.
hint: It trades 2√(2(1 − 0.8)) dollars a week.
explain: It earns 20.05 basis points and pays 12.65 for trades of 1.26 dollars. That leaves 7.4, a bit more than a third of a true signal.

```python check
import numpy as np
earned = 1e4*np.sqrt(2*np.pi)*0.02*0.04
paid = 10*2*np.sqrt(2*(1 - 0.8))
assert round(earned, 2) == 20.05 and round(paid, 2) == 12.65
answer = earned - paid
```

=== numeric | implied-signals-blur | A weight for nothing
skills: implied.signal-testing
minutes: 4
level: advanced

From month to month the forecasts in the option prices vary with variance 0.30. Your reading of the price carries an error of variance 0.10. The past month is a second reading of the same forecast, with an error of variance 0.20. What weight does the past month get in a regression with both?

answer: 0.27
tol: 0.012
hint: Its weight has the error of the price above the fraction bar, times 0.30.
hint: Below the bar stands 0.30 × (0.10 + 0.20) + 0.10 × 0.20.
explain: 0.030 over 0.110 is 0.27. The past month knows nothing that the price does not know. Half the error in the reading would bring the weight down to 0.18.

```python check
weight = lambda U, V=0.20, s=0.30: s*U/(s*(U + V) + U*V)
answer = weight(0.10)
assert round(answer, 2) == 0.27 and round(weight(0.05), 2) == 0.18
```

=== quiz | implied-signals-repeat | The same study at home
skills: implied.signal-testing
minutes: 3
level: advanced

You collect prints and quotes, sign each trade by the quote, and compute puts bought over puts and calls bought. What does the study of 1990 to 2001 lead you to expect?

- [ ] The full result, since the trades are the same :: The trades are. The columns "opened" and "by whom" are missing.
- [ ] Nothing at all, not even on the next day :: There was a short effect. The authors ask whether it is price pressure.
- [ ] A stronger result, since records are better today :: Better clocks do not add the names of the parties.
- [x] A short effect that turns back after some days :: The authors found it with the public record: a day or two, and back.
hint: The authors computed the ratio twice.
explain: What foretold the shares was the part of the record that the public signs could not recover.

=== multi | implied-signals-doubt | A t statistic of four
skills: implied.signal-testing, implied.signal-rent
minutes: 4
level: advanced

A signal shows a t statistic of 4.0. Which facts should make you doubt it?

- [x] It is the best of 10,000 signals that were tried. :: By chance alone the best of so many passes 4 in about half of all cases.
- [ ] Its correlation with returns is only 0.02. :: Real signals look like that. The question is what it costs to use.
- [x] The test uses the shares that are in the index today. :: They are in it because they did well. The past knew nothing of that.
- [x] Its profit comes from selling short shares that cost 30 % a year to borrow. :: Then the lender receives the profit.
- [ ] It explains less than a thousandth of the variance of returns. :: With many shares that is enough for a t of 4, and it can be enough to earn.
hint: What makes a t statistic large without skill, or skill worthless?
explain: Selection, foresight and an unpaid bill make false signals. Smallness does not. In this trade the truth is small.

```python check
from scipy.stats import norm
p = 2*norm.sf(4.0)
assert 0.42 < 1 - (1 - p)**10000 < 0.52
```

=== case | implied-signals-list | Ten names every evening
skills: implied.signal-testing
minutes: 9
level: advanced

A friend sends you a list. Every evening it names the ten shares with the most premium spent on calls that day. With it comes a note: "On 250 evenings the ten names gained 1.9 % on average, against 0.1 % for the market. The list knows."

You ask for the days after, and a table arrives.

| Average gain of the ten names, less the market | |
|---|---|
| The day of the list | 1.80 % |
| The next day | 0.07 % |

A single share moves by 3 % a day.

step: What do the 1.8 % tell you?
- [x] Calls are bought in shares that are rising. :: The list is made in the evening from what happened during the day.
- [ ] The buyers of calls knew what was coming. :: The gain came on the same day, and much of it before they bought.
- [ ] The list should be made in the morning. :: Then it would list yesterday's premium, and that is the second row.
- [ ] The market was unusually weak in that year. :: It gained 0.1 % a day, which is a good year.
explain: A list that is closed in the evening cannot be bought at the morning's price. The first row describes the selection, not a forecast.

step: How sure is the second row?
- [ ] Quite sure, since 2,500 names stand behind it. :: Each of them moves by 3 % a day. Work out the error first.
- [ ] It must be wrong, as 0.07 % is too small to matter. :: Over a year 0.07 % a day would be 18 %.
- [x] Not at all, with an error of about 0.06. :: 3 % over the root of 2,500 is 0.06, so the t statistic is near 1.
- [ ] Nobody can say without the prices of the options. :: Spread and number are enough.
explain: And 0.06 is too kind, because ten names on one evening often move together. A year is far too short for an effect of this size.

step: A new note: "On Tuesdays, with small companies and calls under two weeks, it is 0.6 % with a t of 2.6." What do you ask?
- [ ] Whether it also works on Wednesdays. :: That is one more try, and tries are the problem.
- [ ] How large the small companies are. :: The size is part of the rule that was just found.
- [ ] Whether the t statistic uses robust standard errors. :: It should, and it would not help.
- [x] How many rules were tried before. :: Five days, three sizes and four lives are sixty rules.
explain: Of sixty rules without any truth in them, the best shows a t above 2.6 in about four cases of ten. That is the second gate again.

step: What would convince you?
- [ ] Three more years of old data with the same rule. :: Better than nothing, if nobody has looked at them. Somebody probably has.
- [x] The rule, written down today, on evenings to come. :: Nobody can fit a rule to evenings that have not happened.
- [ ] A page that shows the list in real time. :: It would show the list. The question is what follows it.
- [ ] The same finding by somebody else with this record. :: From the same evenings it is the same finding.
explain: McLean and Pontiff followed 97 published signals. They earned 26 % less outside the years in which they were found, and 58 % less after publication [@mclean2016]. The future is the only data that nobody has looked at.

```python check
import numpy as np
from scipy.stats import norm
error = 3/np.sqrt(2500)
assert round(error, 2) == 0.06 and round(0.07/error, 1) == 1.2
best = 1 - (1 - 2*norm.sf(2.6))**60
assert 0.38 < best < 0.45, best
assert round(0.07*250) in (17, 18)
```

=== match | implied-signals-questions | Six sentences, six questions
skills: implied.signal-testing, implied.signal-rent
minutes: 4
level: advanced

You will hear all six again. Behind each stands a pair of things that are easily taken for one another. Price and chance. Print and person. Skill and a lucky record. Forecast and bill. Cause and echo. Truth and search. Give every sentence the question that decides it.

Options give a crash a chance of 10 %. => Is that the price, and how often does it happen?
Dealers are short gamma tonight. => Which file names them, or which rule was used?
Selling volatility has gained for seven years. => How many falls are in the record?
The calls are cheap, so the share will trail. => What does the share cost to borrow?
Flow and price rise in the same minute. => How old were the quotes?
This rule has a t statistic of 2.6. => How many rules were tried?

=== read | implied-signals-flows | What the pages of Flows do not prove
skills: implied.signal-testing, implied.signal-rent
minutes: 10
level: advanced

The other half of this site is called Flows. It shows, name by name, what options cost and what was traded in them. You can now say what such a page knows. It is a good deal. This last lesson is about the rest, and it is written as plainly as possible.

**A priced range is not a forecast.** The [page of a name](/flows/ticker/) draws the range that its options pay for. That is the second law of [module 3](/lab/option-implied-information/#implied-premium-idea). It holds the chance and the fear together. In SYA101 the options gave 12.3 % to ending below 90 in three months. The truth was 5.8 %. On a page of real names nobody can print the second number.

**The worth of a view is its worth if you are right.** On the [drawing page](/flows/draw/) you bend the priced odds into your own and read how fast money would grow. In SYA101 the true view, staked in full for a year, grows at a log rate of 10.1 % above interest. If the prices were the truth, the same stake would lose at 13.8 %. No price can say which it is. [Two forecasters, one purse](/lab/logit-probit/#logit-calibration-idea) has the arithmetic.

**A side is not a person.** Premium bought and premium sold are signed by the quote at the time of the print. That tells you which side was in a hurry. It does not say who that was, whether they opened or closed, or what else they hold. In a recent study more than 60 % of the option volume came from private investors, who lost money on average [@bryzgalova2023].

**A dealer's sign is a convention.** The gamma by strike is long for calls and short for puts because a rule says so. In [module 4](/lab/option-implied-information/#implied-dealers-tenth) one call in ten was enough to turn it.

**Moving together is not moving.** On the [page of the market](/flows/market/) flow and price share a clock. They would do so if every trade were a coin toss and the quotes were half a minute old.

**The top of a list is the top of a list.** The [screen](/flows/screen/) ranks hundreds of names every evening, and one of them is first. Among 900 names of pure chance the largest value stands 3.2 spreads above the mean on an average evening.

And there is one more, which is not about the page. It is about you, watching a name you know.

::: statement One name cannot show it
Let a signal have the correlation $c$ with next week's return of one share. To reach a t statistic of $t$ on average, you must watch it for

$$ {#eq:weeks}
W = \Big(\frac{t}{c}\Big)^2
$$

weeks.
:::

::: proof One share
This is the t statistic $c\sqrt{NW}$ of the [first lesson](/lab/option-implied-information/#implied-signals-evidence) with $N = 1$, solved for $W$.
:::

::: example A hundred and twenty-three years
Take $c = 0.025$, the signal that survived all five gates, and ask for $t = 2$. The answer is 6,400 weeks, or 123 years. After one year of watching, the average t statistic is 0.18. In 43 of 100 years a signal that is *right* has been wrong on balance.
:::

So you will meet a name where the flow "called it" three times. You will meet one where it failed three times. Neither says anything about the flow. This holds for the best signal in this course, and for every sentence that begins with "last time this happened".

::: pitfall Honest pictures, dishonest memory
Nothing on the pages is false. The trouble starts in the head, which keeps the hits and drops the misses. A page cannot help against that. A list can: write down what you expect, with a date, before you know.
:::

::: practice What the pages are good for
- **How much may it move?** This is [what options know best](/lab/option-implied-information/#implied-signals-size), once the premium is taken off.
- **What does safety cost tonight?** Compare the priced move with the moves of the past weeks, and with its own price a month ago. That is a price, and it is read correctly.
- **What is the report priced for?** Two expiries around the date give the move, as in [module 3](/lab/option-implied-information/#implied-premium-event).
- **What does the share cost to borrow?** The pairs of calls and puts say it before anybody announces it.
- **Where could hedging matter?** Large open interest near the price in the last days before an expiry is a reason to look, with either sign.
- **Where should I start to read?** An unusual evening in the options of a company is a good question. It is never the answer.
:::

This course began with two prices, 5.74 and 7.70, and a gap of almost three dollars that looked like free money. It turned out to be a rent. That was typical. Nearly everything in option prices that looks like a view of the direction is a bill. It is for the loan of a share, or for the hedge that cannot be made. Or it is for the fear of a day that comes once in four years. What is left after all bills are paid is small. It is slow, it needs many names and much patience, and it does not show itself on any single evening.

**Options know how much, and what it costs to be safe from it. They hardly know which way.** Whoever tells you more should show you the five gates.

```python check
import numpy as np
from math import factorial
from scipy.stats import norm
x = np.linspace(3, 5.6, 5201)
def law(falls, T=1.0, show=norm.pdf, at=x):
    # the log of the end price: a weighted sum of bells, one a number of falls
    out = 0
    for n in range(25):
        m = np.log(100) + (0.0935 - 0.14**2/2)*T - 0.10*n
        s = (0.14**2*T + n*0.06**2)**0.5
        p = np.exp(-falls*T)*(falls*T)**n/factorial(n)
        out = out + p*show(at, m, s)
    return out
for falls, told in ((1.0, 12.3), (0.25, 5.8)):
    assert round(100*law(falls, 0.25, norm.cdf, np.log(90)), 1) == told
true, priced = law(0.25), law(1.0)
gain, cell = np.log(true/priced), x[1] - x[0]
assert abs((priced*np.exp(gain)).sum()*cell - 1) < 1e-4
assert round(100*(true*gain).sum()*cell, 1) == 10.1
assert round(100*(priced*gain).sum()*cell, 1) == -13.8
W = (2/0.025)**2
assert W == 6400 and round(W/52) == 123
year = 0.025*np.sqrt(52)
assert round(year, 2) == 0.18 and round(100*norm.cdf(-year)) == 43
x = np.linspace(-10, 10, 200001)
top = np.trapz(x*900*norm.pdf(x)*norm.cdf(x)**899, x)
assert round(top, 1) == 3.2, top
```
