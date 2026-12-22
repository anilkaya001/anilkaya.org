---
course: financial
module: garch
title: 3 · GARCH, or how long a storm lasts
summary: Tomorrow's variance from today's surprise and yesterday's belief, and why its memory looks longer than it is.
---

=== read | financial-garch-guide | How long does a storm last?
skills: financial.garch
minutes: 11
level: applied
figure: financial/band

On 14 October 2008 the volatility of Google stood at 4.8 % a day, twice its usual 2.4 %. How long does such a storm last?

Ask the most widely used model of volatility, and it answers: after 51 trading days half of the excess is gone. Give every year a level of its own, and the same model answers 5.5 days, on the same prices. No software made a mistake.

To see which answer to believe, you need to know what the model can hear, and what it cannot.

::: statement A level, a surprise and a belief
Let the return of day $t$ be $r_t = \sigma_t z_t$, with independent shocks $z_t$ of mean zero and variance one. In the GARCH(1,1) model, with $p = \alpha + \beta < 1$,

$$ {#eq:garch}
\sigma_{t+1}^2 = (1 - p)\,\bar\sigma^2 + \alpha\, r_t^2 + \beta\,\sigma_t^2 .
$$

Then the variance expected this evening for the day $h$ days ahead is

$$ {#eq:ahead}
\E_t[\sigma_{t+h}^2] = \bar\sigma^2 + p^{\,h-1}\big(\sigma_{t+1}^2 - \bar\sigma^2\big),
$$

and half of any excess is gone after $\ln\tfrac12 / \ln p$ days.
:::

Three voices, with weights that add up to one. A level $\bar\sigma^2$ that never changes. Today's surprise, which $\alpha$ makes loud or faint. And this morning's belief, which $\beta$ carries over. Software prints the first term as one number, $\omega = (1-p)\,\bar\sigma^2$. Bollerslev wrote the model down in 1986 [@bollerslev1986].

::: proof Why one number decides how fast it fades
Nobody knows the shocks to come, so this evening $\E_t[r_{t+h}^2] = \E_t[\sigma_{t+h}^2]$. Take the expectation of [eq:garch] one day further out:

$$
\E_t[\sigma_{t+h+1}^2] = (1-p)\,\bar\sigma^2 + p\,\E_t[\sigma_{t+h}^2].
$$

Subtract $\bar\sigma^2$ on both sides. The gap to the level shrinks by the factor $p$ every day, whether a surprise or a belief had made it. And $p^h = \tfrac12$ gives $h = \ln\tfrac12/\ln p$.
:::

::: example What one wild day does
The fit to Google has $\alpha = 0.051$, $\beta = 0.936$ and a level of 2.36 %. After a calm day at the level, the share falls by 10 %. Its variance rises from 5.6 to $5.6 + 0.051\,(100 - 5.6) = 10.4$, and its volatility from 2.4 to 3.2 %. Without further news it still stands at 2.8 % ten weeks later.
:::

## The level that moved

The 51 days contain a claim: that the level was the same from 2004 to 2008. The spread of the daily returns, year by year, was 3.2, 2.0, 2.1, 1.5 and 3.2 %.

A model that knows only one level has to explain a wild year in another way: as one long storm. So it finds a long memory. Lamoureux and Lastrapes warned of this in 1990 [@lamoureux1990].

How strong is the effect? Take a hundred simulated markets whose storms halve in 5.4 days, on a level that steps once a year as Google's did. The usual fit reports 46 days in the middle one, and at least 23 in nineteen out of twenty.

Then the short answer must be right? Take a hundred markets with *one* level for ever, and storms that halve in 53 days. Divide each return by the spread of its year, and about 15 days are left. So neither number can be taken as it stands. **Four years cannot tell a long storm from a new climate.**

For tomorrow it does not matter: the two answers are 4.8 and 4.7 %. For a day one month ahead they are 4.3 and 3.3 %, and that is the price of an option or the size of a reserve.

Researchers now give the model both: storms that fade in days, on a level that drifts over years. Engle and Rangel did so for nearly 50 countries in 2008 [@engle2008]. Engle, Ghysels and Sohn drive the slow part by inflation and industrial production, and gain at long horizons [@engle2013]. The price is one more speed to choose.

## What it cannot hear

The model squares the return, so a fall and a rise of 10 % sound alike. Drag the day in the picture of this lesson from a fall to a rise, and the band after it opens just as wide. Glosten, Jagannathan and Runkle gave it an extra ear for falls in 1993 [@glosten1993]. Hansen and Lunde let 330 models compete. For exchange rates none beat the plain GARCH(1,1). For the shares of IBM, those with an ear for falls did [@hansen2005].

And it believes every return. A price that leaps once rings as loudly as the first day of a storm. [Module 6](/lab/financial-econometrics-risk-factor-models/#financial-realised-alarm) hears such an alarm, and builds a model that doubts.

::: pitfall "It is 0.99, so shocks last for ever"
Long storms give a sum near one. So does a level that moved once, and so does a sample with one crisis at its end. Fit each half of the record again before you call the memory a property of the market.
:::

::: practice Four looks at a fitted GARCH
- Divide each return by its $\sigma_t$. The squares of these quotients should have no memory left.
- State the half-life with its range. In the next lesson you will see how wide it is.
- Fit the halves of the record apart, and compare the levels first.
- Normal shocks are a convenience. The estimates survive fat tails, the usual errors do not, so ask for robust ones [@bollerslev1992].
:::

```python check
import numpy as np
import matplotlib.cbook as cbook
from scipy.signal import lfilter
d = cbook.get_sample_data("goog.npz", np_load=True)["price_data"]
r = 100*np.diff(np.log(d["close"]))
r = r - r.mean()
year = d["date"][1:].astype("datetime64[Y]")
S = np.array([r[year == y].std() for y in year])
assert [round(r[year == y].std(), 1) for y in np.unique(year)] == [
    3.2, 2.0, 2.1, 1.5, 3.2]
half = lambda p: np.log(0.5)/np.log(p)
assert round(half(0.9866)) == 51 and round(half(0.987)) == 53
assert 5.3 < half(0.8816) < 5.6 and round(half(0.985)) == 46
level = 2.36**2
after = level + 0.051*(100 - level)
assert [round(x, 1) for x in (level, after, after**0.5)] == [5.6, 10.4, 3.2]
assert round((level + 0.9866**50*(after - level))**0.5, 1) == 2.8
P = [.70, .76, .81, .85, .88, .90, .92, .93, .94, .95, .96, .97, .98,
     .985, .99, .995]
def memory(x):
    # the best alpha + beta on a table, for every row of x
    e2, best, kept = x**2, np.full(len(x), -np.inf), np.zeros(len(x))
    level = e2.mean(1, keepdims=True)
    for p in P:
        for a in (.02, .035, .05, .065, .08, .10, .13, .17):
            news = np.hstack([level, (1 - p)*level + a*e2[:, :-1]])
            v = lfilter([1], [1, a - p], news)
            fit = -(np.log(v) + e2/v).sum(1)
            kept, best = np.where(fit > best, p, kept), np.maximum(fit, best)
    return kept
def market(g, a, p):
    x, v = np.empty((len(r), 100)), np.ones(100)
    for t in range(-200, len(r)):
        now = np.sqrt(v)*g.normal(size=100)
        if t >= 0:
            x[t] = now
        v = (1 - p) + a*now**2 + (p - a)*v
    return x.T
def by_year(x):
    out = x.copy()
    for y in np.unique(year):
        out[:, year == y] /= x[:, year == y].std(1, keepdims=True)
    return out
g = np.random.default_rng(1)
steps = memory(market(g, .066, .88)*S)
assert np.median(steps) == .985 and (steps >= .97).mean() > 0.9
one = memory(by_year(market(g, .051, .987)))
assert .945 < np.median(one) < .965
crisis = np.r_[np.ones(len(r) - 100), 3*np.ones(100)]
assert np.median(memory(market(g, .066, .88)*crisis)) >= .98
```

=== interactive | financial-garch-lab | Fit it by hand
skills: financial.garch
minutes: 7
level: applied
param: alpha | How loud a surprise is heard, α | 0.01 to 0.3 by 0.01 | 0.2
param: p | What is kept from day to day, α + β | 0.8 to 0.995 by 0.005 | 0.9

The dots are the sizes of Google's returns since the summer of 2007. The line is the volatility that a GARCH with your two numbers knew the evening before. The fit counts all 1,046 days. The best that software finds is −2,310.1.

At the start the line jumps at every noise. Come within two points of the best. Then keep going: how short, and how long, can the half-life be while you stay within two points?

```python
import numpy as np
import matplotlib.pyplot as plt
import matplotlib.cbook as cbook
from scipy.signal import lfilter

d = cbook.get_sample_data("goog.npz", np_load=True)["price_data"]
r = 100*np.diff(np.log(d["close"]))
r = r - r.mean()

a, p = {{alpha}}, {{p}}
level = (r**2).mean()
# the variance of every day, as it was known the evening before
news = np.r_[level, (1 - p)*level + a*r[:-1]**2]
v = lfilter([1], [1, -(p - a)], news)
fit = -np.sum(np.log(2*np.pi*v) + r**2/v)/2

print(f"fit {fit:,.1f}, which is {-2310.1 - fit:.1f} below the best")
print(f"half-life of a storm: {np.log(0.5)/np.log(p):.0f} days")

last = slice(-330, None)
since = d["date"][1:] - np.datetime64("2004-01-01")
when = 2004 + since.astype(int)/365.25
plt.figure(figsize=(6, 3.7))
plt.plot(when[last], np.abs(r[last]), ".", color="C0", ms=4,
         label="size of the return")
plt.plot(when[last], np.sqrt(v[last]), color="C1", lw=2,
         label="volatility known the evening before")
plt.xticks([2007.5, 2008, 2008.5], ["July 2007", "January 2008", "July"])
plt.ylim(0, 19)
plt.legend()
plt.ylabel("% a day")
```

A half-life of 23 days ($p = 0.97$, $\alpha = 0.07$) lies within two points of the best. So does one of 138 days ($p = 0.995$, $\alpha = 0.04$). The likelihood is a long flat ridge: louder and shorter, or fainter and longer, fit these four years almost equally well. A rule of thumb calls everything within 1.9 points compatible with the data. With tails as fat as these, the honest range is wider still.

```python check
def fitted(a, p):
    v = lfilter([1], [1, a - p], np.r_[level, (1 - p)*level + a*r[:-1]**2])
    return -np.sum(np.log(2*np.pi*v) + r**2/v)/2
A, Q = np.arange(1, 31)/100, np.arange(160, 200)/200
table = np.array([[fitted(a, q) for a in A] for q in Q])
near = Q[(table > -2310.1 - 2).any(1)]
assert -2310.4 < table.max() < -2310.0
assert near.min() == 0.97 and near.max() == 0.995, near
assert fitted(0.07, 0.97) > -2312.1 and fitted(0.04, 0.995) > -2312.1
half = lambda q: round(np.log(0.5)/np.log(q))
assert (half(0.97), half(0.995)) == (23, 138)
```

=== code | financial-garch-worked | Two climates from one record
skills: financial.garch
minutes: 12
level: applied

Fit the model yourself. The whole of it is one filter: the variance of a day is a fading sum of the squares before it. Twice you give it the 1,046 returns of Google. First as they are. Then each divided by the spread of its own year.

Both fits then forecast the volatility of the next 250 days from the evening of 14 October 2008. Where will the two curves start, and where will they end?

```python
import numpy as np
import pandas as pd
import matplotlib.pyplot as plt
import matplotlib.cbook as cbook
from scipy.optimize import minimize
from scipy.signal import lfilter

d = cbook.get_sample_data("goog.npz", np_load=True)["price_data"]
r = pd.Series(100*np.diff(np.log(d["close"])), index=d["date"][1:])
r = r - r.mean()

def variances(a, p, x):
    # one number a day, and at the end the one for tomorrow
    level = np.mean(x**2)
    news = (1 - p)*level + a*x**2
    return lfilter([1], [1, -(p - a)], np.r_[level, news])

def misfit(q, x):
    a, p = q
    if not 0 < a < p < 1:
        return np.inf
    v = variances(a, p, x)[:-1]
    return np.sum(np.log(v) + x**2/v)/2

# every day gets the spread of its year (then try to_period("Q"))
own = r.index.to_period("Y")
spread = r.groupby(own).transform("std", ddof=0)
answers = {"one level": (r.values, 1),
           "a level a year": ((r/spread).values, spread.iloc[-1])}

plt.figure(figsize=(6, 3.7))
print("                 alpha   beta   half-life")
for (name, (x, unit)), colour in zip(answers.items(), ["C1", "C2"]):
    a, p = minimize(misfit, [0.08, 0.95], args=(x,),
                    method="Nelder-Mead").x
    level, tomorrow = np.mean(x**2), variances(a, p, x)[-1]
    ahead = level + p**np.arange(250)*(tomorrow - level)
    path = unit*np.sqrt(ahead)
    answers[name] = a, p, path
    print(f"{name:<15}{a:7.3f}{p - a:7.3f}"
          f"{np.log(0.5)/np.log(p):7.1f} days")
    print(f"   tomorrow {path[0]:.1f} %, in a month {path[20]:.1f}, "
          f"in a year {path[-1]:.1f}")
    plt.plot(np.arange(1, 251), path, color=colour, label=name)
plt.ylim(0, 5.5)
plt.legend()
plt.xlabel("trading days ahead")
plt.ylabel("expected volatility, % a day")
```

They agree about tomorrow, because both have heard the same last weeks. Then they part. With one level the storm fades slowly, towards the calm average of four years. With a level a year it is over within weeks, but it ends in the wild climate of 2008, and stays there.

So the same record gives a high forecast for next month and a low one for next year, or the other way round. No test on these prices will settle it. The question to ask is what changed in 2008, and whether it will change back.

Now give every *quarter* a level of its own. Nothing is left of the storms: the half-life falls to a fifth of a day. A level that may move as often as it likes explains everything and forecasts nothing.

Every estimate here maximises a [likelihood](/lab/maximum-likelihood-numerical-econometrics/) with normal shocks. Google's shocks are not normal. The estimates aim at the right place all the same, as that course shows, but their errors need a sandwich.

```python check
(a1, p1, one), (a2, p2, two) = answers.values()
assert [round(q, 3) for q in (a1, p1 - a1, a2, p2 - a2)] in (
    [0.051, 0.936, 0.066, 0.815], [0.051, 0.935, 0.066, 0.815])
assert round(np.log(0.5)/np.log(p1)) in (51, 52)
assert 5.3 < np.log(0.5)/np.log(p2) < 5.6
assert [round(v, 1) for v in (one[0], one[20], one[-1])] == [4.8, 4.3, 2.5]
assert [round(v, 1) for v in (two[0], two[20], two[-1])] == [4.7, 3.3, 3.2]
own = r.index.to_period("Q")
x = (r/r.groupby(own).transform("std", ddof=0)).values
p = minimize(misfit, [0.08, 0.95], args=(x,), method="Nelder-Mead").x[1]
assert p < 0.06 and round(np.log(0.5)/np.log(p), 1) == 0.2
```

=== codechallenge | financial-garch-challenge | From tomorrow to the month ahead
skills: financial.garch
minutes: 12
level: applied

A package has fitted a GARCH(1,1) to daily returns in per cent, and prints $\omega$, $\alpha$ and $\beta$. Today's variance was 21, and today's return was −5 %.

Give the long-run variance as `level`, the half-life in days as `half_life`, and tomorrow's variance as `tomorrow`. Then the volatility of the sum of the next 21 daily returns, in per cent, as `month`: the root of 21 expected variances added up.

```python starter
import numpy as np

omega, alpha, beta = 0.075, 0.051, 0.9355
var_today, r_today = 21.0, -5.0

p = alpha + beta
level = ...
half_life = ...
tomorrow = ...
month = ...
```

```python tests
right = omega/(1 - alpha - beta)
assert np.isclose(level, right), "the level: omega over 1 - alpha - beta"
right = np.log(0.5)/np.log(alpha + beta)
assert np.isclose(half_life, right), "half_life: ln(1/2) over ln p"
next_day = omega + alpha*r_today**2 + beta*var_today
assert np.isclose(tomorrow, next_day), "tomorrow: omega, news, belief"
v, total = next_day, 0
for _ in range(21):
    total += v
    v = omega + (alpha + beta)*v
assert np.isclose(month, np.sqrt(total)), "add 21 variances, then the root"
print(f"level {np.sqrt(level):.1f} % a day, half-life {half_life:.0f} days")
print(f"tomorrow {np.sqrt(tomorrow):.1f} % a day")
print(f"the month ahead {month:.1f} %, "
      f"by the root of time {np.sqrt(21*tomorrow):.1f} %, "
      f"in calm weather {np.sqrt(21*level):.1f} %")
```

```python solution
import numpy as np

omega, alpha, beta = 0.075, 0.051, 0.9355
var_today, r_today = 21.0, -5.0

p = alpha + beta
level = omega/(1 - p)
half_life = np.log(0.5)/np.log(p)
tomorrow = omega + alpha*r_today**2 + beta*var_today
ahead = level + p**np.arange(21)*(tomorrow - level)
month = np.sqrt(ahead.sum())
```

hint: At the level nothing changes: `level = omega + p*level`. Solve for it.
hint: `tomorrow = omega + alpha*r_today**2 + beta*var_today`. The sign of the return does not matter.
hint: `level + p**np.arange(21)*(tomorrow - level)` holds the 21 variances. Add, then take the root.
success: Variances add up over days, volatilities do not. In a storm the root of time promises too much, in calm weather too little.

```python check
assert [round(x, 1) for x in (level**0.5, half_life, tomorrow**0.5)] == [
    2.4, 51.0, 4.6], (level**0.5, half_life, tomorrow**0.5)
assert month < np.sqrt(21*tomorrow)
```

=== case | financial-garch-case | The best fit loses the next year
skills: financial.garch
minutes: 9
level: applied

On the last evening of 2007 you fit four models of volatility to the 847 returns of Google so far. In October 2008 you look how they did on the 199 days since, without fitting anything again. The fit is a log-likelihood: high is good.

| | Numbers fitted | Fit before 2008 | Fit in 2008 |
|---|---|---|---|
| The same variance every day | 1 | −1,832.8 | −565.4 |
| A fading average, 0.94 of yesterday and 0.06 of the last square | 0 | −1,797.5 | −531.8 |
| GARCH(1,1) | 3 | −1,775.7 | −548.1 |
| GARCH with an extra ear for falls | 4 | −1,775.5 | −547.8 |

The spread of the returns was 2.1 % a day before 2008, and 3.2 % in 2008.

step: Before 2008, GARCH beats the fading average by 22 points. What does it know that the average does not?
- [ ] It hears surprises, and the average does not hear them. :: Both add today's square with a weight.
- [ ] Nothing: three more numbers alone are worth 22 points. :: Three useless numbers are worth about 1.5 points.
- [x] It knows a level to come back to. :: The average has none. Its forecast for next year is its forecast for tomorrow.
explain: With weights that add up to one and no $\omega$, nothing pulls the average back. In a market with a steady level that is a real loss.

step: The extra ear for falls adds 0.2 points. What do you conclude?
- [x] For Google before 2008 it is not worth its number. :: One useless number is worth half a point on average. This one did not even reach that.
- [ ] The market hears falls and rises of all shares alike. :: This record says so about one share in three and a half years.
- [ ] The software must have failed to find the best fit. :: Its estimate for falls is 0.034 above that for rises. It is just not needed to fit these days.
explain: For the shares of IBM, Hansen and Lunde found that this ear pays. A fact about shares is not a fact about each share.

step: In 2008 the fading average wins by 16 points. Why?
- [ ] Models with fewer numbers forecast better, always and everywhere. :: The first model has only one, and it comes last.
- [x] Because the level had moved, and GARCH pulled back to the old one. :: The average cannot be wrong about a level that it does not have.
- [ ] GARCH had been fitted badly, on too few days. :: It has the best fit of the past there is. That was not the question.
explain: On average over 2008 GARCH expected 2.6 % a day, the fading average 2.8 %. What came was 3.2 %.

step: What do you do on the last evening of 2008?
- [x] Fit again on recent years, and run both side by side. :: A level that is allowed to age is the weak point of the model. Report where the two part.
- [ ] Use the fading average from now on, as 2008 has proved it better. :: The 16 points come with a $t$ statistic of 1.0. One storm is one storm.
- [ ] Keep GARCH as it was fitted in 2007, with the best fit of all. :: Its level is a year older, and known to be wrong.
explain: Two cheap models that fail in different ways tell you more than one good one. When they part, ask whether the level has moved.

```python check
import numpy as np
import matplotlib.cbook as cbook
from scipy.optimize import minimize
from scipy.signal import lfilter
d = cbook.get_sample_data("goog.npz", np_load=True)["price_data"]
r = 100*np.diff(np.log(d["close"]))
old = d["date"][1:] < np.datetime64("2008-01-01")
x = r - r[old].mean()
e2, fall = x**2, x < 0
s0 = e2[old].mean()
def run(w, a, g, b):
    return lfilter([1], [1, -b],
                   np.r_[s0, w + (a + g*fall[:-1])*e2[:-1]])
def fit(v, days):
    return -0.5*(np.log(2*np.pi*v) + e2/v)[days]
def garch(q):
    a, g, p = q[0], q[1] if len(q) == 3 else 0, q[-1]
    if not (a > 0 and a + g > 0 and a + g/2 < p < 1):
        return np.full(len(x), np.nan)
    return run((1 - p)*s0, a, g, p - a - g/2)
def best(start):
    def loss(q):
        total = fit(garch(q), old).sum()
        return -total if total == total else 1e9
    fine = {"xatol": 1e-6, "fatol": 1e-7, "maxiter": 3000}
    return minimize(loss, start, method="Nelder-Mead", options=fine).x
q1, q2 = best([0.1, 0.92]), best([0.1, 0.02, 0.92])
models = [np.full(len(x), s0), run(0, 0.06, 0, 0.94), garch(q1), garch(q2)]
told = [(-1832.8, -565.4), (-1797.5, -531.8), (-1775.7, -548.1),
        (-1775.5, -547.8)]
for v, (a, b) in zip(models, told):
    assert abs(fit(v, old).sum() - a) < 0.15, (a, fit(v, old).sum())
    assert abs(fit(v, ~old).sum() - b) < 0.35, (b, fit(v, ~old).sum())
assert (old.sum(), (~old).sum()) == (847, 199)
assert round(s0**0.5, 1) == 2.1 and round(r[~old].std(), 1) == 3.2
assert abs(q2[1] - 0.034) < 0.004
expect = [round(np.sqrt(v[~old]).mean(), 1) for v in models[1:3]]
assert expect == [2.8, 2.6], expect
g = fit(models[1], ~old) - fit(models[2], ~old)
u, n = g - g.mean(), len(g)
s = u @ u/n + 2*sum((1 - k/11)*(u[k:] @ u[:-k])/n for k in range(1, 11))
assert round(g.mean()/np.sqrt(s/n), 1) in (1.0, 1.1), g.mean()/np.sqrt(s/n)
```

=== match | financial-garch-match | Six temperaments
skills: financial.garch
minutes: 5
level: applied

Two numbers are enough to give a market a temperament, and a third one adds an ear for falls. Match the numbers to the behaviour.

α = 0.30 and β = 0.50 => Every surprise is loud, and forgotten within days
α = 0.03 and β = 0.96 => One bad day changes little, and a bad season lasts for months
α = 0 => Volatility never hears any news
α + β = 1 and ω = 0 => There is no level to return to: tomorrow's forecast holds for every later day
ω four times as large, α and β as before => The same pattern on twice the volatility
An extra weight on squares after a fall => Minus five per cent stirs the market more than plus five
