---
course: financial
module: tail-risk
title: 4 · The line and beyond
summary: Value at risk and expected shortfall as one minimum, and how to catch a risk report that lies.
---

=== read | financial-tail-risk-guide | Three rare days in a row
skills: financial.value-at-risk, financial.expected-shortfall
minutes: 11
level: applied
figure: financial/line

On 8 November 2007 Google lost 5.3 %. Take the 250 days before it and ask which loss one day in a hundred exceeds. The answer is 3.8 %, so this was one of the rare days. The next day lost 4.3 % and crossed the line again. So did the day after that.

Three such days in a row are not bad luck. Each of the three would have been among the three worst of the 250 days before it. The line had treated those days as if they were all alike, and you know since module 2 that they are not.

So what does such a line promise, what does it hide, and how do you catch one that lies?

::: statement One minimum holds both numbers
Let $L$ be tomorrow's loss, with a finite mean, and let $p$ be a level such as 0.99. The *value at risk* VaR is the smallest number that the loss exceeds with a chance of no more than $1 - p$. The *expected shortfall* ES is the average loss over the worst share $1 - p$ of all cases. Write $x^+$ for the larger of $x$ and 0. Then the function

$$ {#eq:one}
G(c) = c + \frac{\E\big[(L - c)^+\big]}{1 - p}
$$

is smallest at $c = \mathrm{VaR}$, and its smallest value is $\mathrm{ES}$.
:::

The place of the minimum is the line. Its height is what lies beyond the line. Rockafellar and Uryasev found this in 2000 [@rockafellar2000], and two facts follow at once.

::: proof The minimum, and why merging cannot hurt
Raise $c$ a little. Each loss above $c$ then counts for a little less, so $\E[(L-c)^+]$ falls at the rate $\P(L > c)$. Hence

$$
G'(c) = 1 - \frac{\P(L > c)}{1 - p}.
$$

That is negative below VaR, where too many cases lie beyond, and never negative above it. So the minimum stands at VaR.

How high is it? In the worst share $1 - p$, the cases beyond the line lose VaR and their excess. If the law has a jump at the line, the rest of the share loses just VaR. So the average is $\mathrm{VaR} + \E[(L - \mathrm{VaR})^+]/(1-p)$. That is ES, and it is $G(\mathrm{VaR})$.

Now hold two portfolios with losses $X$ and $Y$ and lines $a$ and $b$. Because $(x + y - a - b)^+ \le (x-a)^+ + (y-b)^+$,

$$
\mathrm{ES}_{X+Y} \le G_{X+Y}(a + b) \le G_X(a) + G_Y(b) = \mathrm{ES}_X + \mathrm{ES}_Y.
$$

The first step holds because a minimum is no larger than any value of the function. So the shortfall of the whole never exceeds the sum of its parts.
:::

## What the line hides

::: example Two loans
You lend 100 to each of two firms. Each fails with a chance of 4 %, independently of the other. Take the level 95 %.

For one loan the line stands at 0, because 4 % is less than 5 %. For both together the chance of a failure is 7.8 %, so the line stands at 100. By VaR the two loans together are worse than one by one.

Expected shortfall averages the worst 5 % of all cases: 80 for each loan and 103 for the pair. That is less than 160. Merging helps, as it should.
:::

A line knows where the bad days begin. It does not know whether they end one step further or at the foot of a cliff. Artzner and co-authors wrote down in 1999 what a sensible measure of risk must obey, and showed how measures built on quantiles fail it [@artzner1999]. Since then the Basel Committee has moved its rules for banks from VaR to ES [@du2017]. They ask for the shortfall at 97.5 % [@basel2023], and the next dial shows what that number is worth.

## Catching a line that lies

**Count.** In 1996 the supervisors set a simple rule for a 99 % line. With up to four crossings in 250 days the bank stays in the green zone [@basel1996]. It still stands today. How good is it? Take a model whose true rate is 2 %, twice what it claims. It passes in 44 % of all years. An honest model fails in 11 %. The picture of this lesson has the same trouble with 1,000 days. Its line expects normal shocks and meets fat-tailed ones, so it is crossed 15 times instead of 10. Luck alone gives anything from 4 to 17.

**Look at the order.** A good line makes every crossing a surprise. If crossings stand side by side, the line slept while the market changed. The count cannot see that. Christoffersen built the test in 1998 [@christoffersen1998], and you will write it below. Engle and Manganelli ask for more [@engle2004]: nothing that was known the evening before may foretell a crossing.

**Let two lines compete.** A count judges one model and never says which of two is better. For that you need a score, and the code lesson has one.

::: pitfall The rarer the day, the weaker the proof
A 99 % line is crossed two or three times a year. A 99.9 % line is crossed once in four years. Kupiec showed in 1995 that checking becomes much harder as the chance becomes smaller, and at the far end virtually impossible [@kupiec1995]. A number for the worst day in a thousand is a belief about a law, not a tested forecast.
:::

::: practice What a risk report says
- The horizon, the level and the money: "one day, 99 %, 1.2 million".
- Both numbers, the line and the shortfall.
- A line that moves with volatility. Pritsker found that a line drawn from past days as they were reacts too little. It also rises after large losses, but not after large gains [@pritsker2006].
- The count of crossings, their order, and whether the evening before could have told.
- The average loss beyond the line, beside the promised one.
:::

```python check
import numpy as np
from scipy.stats import binom
import matplotlib.cbook as cbook
d = cbook.get_sample_data("goog.npz", np_load=True)["price_data"]
loss = -100*(d["close"][1:]/d["close"][:-1] - 1)
day = d["date"][1:]
k = int(np.flatnonzero(day == np.datetime64("2007-11-08"))[0])
lines = [np.quantile(loss[t - 250:t], 0.99) for t in (k, k + 1, k + 2)]
assert [round(x, 1) for x in loss[k:k + 3]] == [5.3, 4.3, 4.8]
assert [round(x, 1) for x in lines] == [3.8, 4.0, 4.2]
assert (loss[k:k + 3] > lines).all()
assert [(loss[t - 250:t] > loss[t]).sum() for t in range(k, k + 3)] == [0, 2, 2]
# the average of the worst half, when the law has jumps
values, chance = np.array([0.0, 100.0, 200.0]), np.array([.9216, .0768, .0016])
G = lambda c: c + (np.maximum(values - c, 0)*chance).sum()/0.05
assert min(G(c) for c in range(0, 201)) == G(100) and round(G(100)) == 103
assert round(100*binom.cdf(4, 250, 0.02)) == 44
assert round(100*binom.sf(4, 250, 0.01)) == 11
one = 1 - 0.96**2
assert round(100*one, 1) == 7.8
both = 0.04**2
assert round(0.04*100/0.05) == 80
assert round((both*200 + (0.05 - both)*100)/0.05) == 103
assert 250*0.01 == 2.5 and abs(1/(252*0.001) - 4) < 0.05
rng = np.random.default_rng(1)
x = 1.3*rng.standard_t(4, 400000)
c = np.linspace(2, 9, 141)
G = [v + np.maximum(x - v, 0).mean()/0.01 for v in c]
var = np.quantile(x, 0.99)
assert abs(c[np.argmin(G)] - var) < 0.15
assert abs(min(G) - x[x > var].mean()) < 0.01
```

=== interactive | financial-tail-risk-lab | Which share looks safer?
skills: financial.value-at-risk, financial.expected-shortfall
minutes: 6
level: applied
param: p | Share of days beyond the line, % | 0.5 to 10 by 0.5 | 1
param: df | Tail of the second share, degrees of freedom ν | 3 to 30 by 1 | 5

Two shares with exactly the same spread. The first is normal, the second has fat tails. The solid lines are their values at risk, the dotted ones their expected shortfalls.

With one day in a hundred beyond the line, the fat tails are where you expect them: further out. Now guess for five days in a hundred, and move the first dial.

```python
import numpy as np
import matplotlib.pyplot as plt
from scipy.stats import norm, t

p, df = {{p}}/100, {{df}}
# a t law has to be shrunk to have a spread of one
shrink = np.sqrt((df - 2)/df)

line_n = norm.ppf(1 - p)
depth_n = norm.pdf(line_n)/p
q = t.ppf(1 - p, df)
line_t = shrink*q
depth_t = shrink*t.pdf(q, df)/p*(df + q*q)/(df - 1)

x = np.linspace(0, 6, 400)
plt.figure(figsize=(6, 3.7))
plt.plot(x, norm.pdf(x), color="C0")
plt.plot(x, t.pdf(x/shrink, df)/shrink, color="C1")
top = 0.55
for line, depth, colour, height in [(line_n, depth_n, "C0", 0.78),
                                    (line_t, depth_t, "C1", 0.94)]:
    plt.plot([line, line], [0, height*top], color=colour)
    plt.plot([depth, depth], [0, height*top], color=colour, ls=":")
plt.text(max(depth_n, depth_t) + 0.1, 0.72*top, "normal", color="C0")
plt.text(max(depth_n, depth_t) + 0.1, 0.88*top, "fat tails", color="C1")
plt.ylim(0, top)
plt.xlabel("loss, in spreads")
plt.yticks([])
print(f"beyond the line on {100*p:.1f} % of days")
print("            line   shortfall")
print(f"normal      {line_n:.2f}   {depth_n:.2f}")
print(f"fat tails   {line_t:.2f}   {depth_t:.2f}")
```

At 5 % the share with the fat tails looks *safer*: 1.56 spreads against 1.64. A law with the same spread and fatter tails has to be quieter in between, and the 5 % line still stands in the quiet part. The lines cross near 3 %. The shortfall is harder to fool: at 5 % it already says 2.24 against 2.06.

Now set the first dial to 2.5, the share that the supervisors' new rule looks at. The shortfall of the normal share is 2.34 there. Its old 99 % line stood at 2.33. **For a bank whose losses are normal the new rule changes nothing.** With fat tails it asks for 2.73 instead of 2.61.

```python check
def pair(p, df=5):
    a, b, s = norm.ppf(1 - p), t.ppf(1 - p, df), np.sqrt((df - 2)/df)
    deep = s*t.pdf(b, df)/p*(df + b*b)/(df - 1)
    return [round(x, 2) for x in (a, s*b, norm.pdf(a)/p, deep)]
assert pair(0.05) == [1.64, 1.56, 2.06, 2.24], pair(0.05)
assert pair(0.01)[1] > pair(0.01)[0]
assert pair(0.031)[1] < pair(0.031)[0] and pair(0.028)[1] > pair(0.028)[0]
assert pair(0.025)[2:] == [2.34, 2.73] and pair(0.01)[:2] == [2.33, 2.61]
```

=== code | financial-tail-risk-worked | Two lines, fourteen crossings each
skills: financial.value-at-risk, financial.expected-shortfall
minutes: 15
level: applied

Two recipes for tomorrow's 99 % line of Google, from August 2005 to October 2008. *Historical simulation* takes the last 250 days as they were. *Filtered* historical simulation divides every loss by the volatility known the evening before, takes the line there, and multiplies by tonight's volatility.

Eight crossings are promised in 796 days, and the two recipes get the same count. Which one would you rather trust, and how would you show it?

```python
import numpy as np
import matplotlib.pyplot as plt
import matplotlib.cbook as cbook
from scipy.signal import lfilter

d = cbook.get_sample_data("goog.npz", np_load=True)["price_data"]
loss = -100*(d["close"][1:]/d["close"][:-1] - 1)
w, p = 250, 0.99

def line_and_depth(x):
    # the 99 % point of the 250 days before each day, and the average
    # of the days beyond it
    past = np.lib.stride_tricks.sliding_window_view(x[:-1], w)
    line = np.quantile(past, p, axis=1)
    beyond = past >= line[:, None]
    return line, (past*beyond).sum(1)/beyond.sum(1)

# a fading average of squared losses, known the evening before
news = np.r_[loss[:30].var(), 0.06*loss**2]
sigma = np.sqrt(lfilter([1], [1, -0.94], news))[:-1]

recipes = {"as they were": line_and_depth(loss)}
line, depth = line_and_depth(loss/sigma)
recipes["scaled"] = line*sigma[w:], depth*sigma[w:]

y = loss[w:]
print(f"{len(y)} days, {len(y)*(1 - p):.0f} crossings promised")
print("            over in a row told came score")
scores = {}
for name, (line, depth) in recipes.items():
    hit = y > line
    row = (hit[1:] & hit[:-1]).sum()
    # the score of a pair: low is good
    excess = np.maximum(y - line, 0)/(1 - p)
    scores[name] = (line + excess)/depth + np.log(depth)
    print(f"{name:<12}{hit.sum():4d}{row:9d}{depth[hit].mean():5.1f}"
          f"{y[hit].mean():5.1f}{scores[name].mean():6.2f}")

since = d["date"][1 + w:] - np.datetime64("2005-01-01")
when = 2005 + since.astype(int)/365.25
plt.figure(figsize=(6, 3.7))
old, new = recipes["as they were"][0], recipes["scaled"][0]
plt.plot(when, y, ".", color="C3", ms=2)
plt.plot(when, new, color="C1", lw=1, label="scaled")
plt.plot(when, old, color="C2", label="as they were")
plt.plot(when[y > old], y[y > old], "o", color="C0", ms=4,
         label="its crossings")
plt.xticks([2006, 2007, 2008])
plt.ylim(0, 18)
plt.legend()
plt.ylabel("loss of the day and the two lines, %")
```

Fourteen and fourteen. Three of the six too many belong to neither recipe. A line drawn from 250 days is an estimate, and `np.quantile` puts it between the third and the fourth worst of them. Even if all days were alike, the next one would cross it in 1.4 % of cases, and not in 1.

But the first recipe was crossed on three days in a row, and the second never on two. On the days beyond, the first had promised an average loss of 5.6 % and 6.7 % came. The second promised 6.1 and got 6.2.

The picture shows why. One line stands still for months and moves in steps. The other breathes. In April 2008 it leaps from 8 to 17 % after a *gain* of 20 %, because the recipe takes every wild day for news about risk. Whether that day deserved such an alarm is a question for [module 6](/lab/financial-econometrics-risk-factor-models/#financial-realised-alarm).

## A score for the pair

The last column ranks them. For a line $v$ and a shortfall $e$ it charges

$$ {#eq:score}
S = \frac1e\Big[\,v + \frac{(y - v)^+}{1 - p}\,\Big] + \log e.
$$

::: proof Why only the true pair wins
The bracket has the expected value $G(v)$ of the first lesson. Whatever $e$ is, it is lowest at $v = \mathrm{VaR}$, where it equals ES. What remains, for $e > 0$, is $\mathrm{ES}/e + \log e$. Its slope in $e$ is $-\mathrm{ES}/e^2 + 1/e$, which is zero at $e = \mathrm{ES}$ only.

A shortfall alone has no such score. If a score is lowest at the same number in two worlds, it is lowest there in a coin toss between them too. Let the loss be 2 for certain in one world, and 4 or 0 with chances $\tfrac14$ and $\tfrac34$ in the other. The average of the worst half is 2 in both. In the toss it is 2.5.
:::

A line alone has a score, the check loss of [quantile forecasts](/lab/univariate-time-series-forecasting/#forecast-distributions-idea). It is this bracket in another dress. Fissler and Ziegel worked out in 2016 which scores a pair can have [@fissler2016]. Patton, Ziegel and Chen built models of the pair on this one [@patton2019]. Nolde and Ziegel want supervisors to run such contests beside the old count, so that accuracy pays [@nolde2017].

And now the honest limit. The gap between the scores is 0.13, and its $t$ statistic is 0.8. Three years of a 99 % line are too few to settle a contest by score. The three days in a row hang by a hair as well. Draw the line between the second and the third worst day, and the first recipe has 12 crossings, none of them in a row.

What does not hang by a hair is the evening before. Four evenings in ten are wilder than the year behind them. Ten of the 14 crossings of the first recipe came after such an evening, and with the other line 9 of 12. **A crossing should surprise even somebody who knows tonight's volatility.** Those of the second recipe do, as far as 14 days can tell: 8 came after a wild evening.

```python check
leap = np.flatnonzero(d["date"][1 + w:] == np.datetime64("2008-04-18"))[0]
assert round(-y[leap]) == 20
assert [round(v) for v in recipes["scaled"][0][leap:leap + 2]] == [8, 17]
plain, scaled = recipes["as they were"], recipes["scaled"]
a, b = y > plain[0], y > scaled[0]
assert (len(y), a.sum(), b.sum()) == (796, 14, 14)
assert ((a[1:] & a[:-1]).sum(), (b[1:] & b[:-1]).sum()) == (2, 0)
got = [round(q, 1) for q in (plain[1][a].mean(), y[a].mean(),
                             scaled[1][b].mean(), y[b].mean())]
assert got == [5.6, 6.7, 6.1, 6.2], got
gap = scores["as they were"] - scores["scaled"]
u, m = gap - gap.mean(), len(gap)
s = u @ u/m + 2*sum((1 - k/11)*(u[k:] @ u[:-k])/m for k in range(1, 11))
assert (round(gap.mean(), 2), round(gap.mean()/np.sqrt(s/m), 1)) == (0.13, 0.8)
# on equal days the line stands between the third and the fourth worst
place = 0.99*249 + 1
assert round(100*(251 - place)/251, 1) == 1.4 and round(796*.0139) == 11
x = np.random.default_rng(8).random((20000, 251))
share = np.mean(x[:, 250] > np.quantile(x[:, :250], 0.99, axis=1))
assert abs(100*share - 1.39) < 0.3, share
# crossings and the evening before them: tonight's volatility over the year's
from scipy.stats import chi2
year = np.array([loss[t - w:t].std() for t in range(w, len(loss))])
wild = sigma[w:] > year
assert round(10*wild.mean()) == 4 and (a & wild).sum() == 10
assert (b & wild).sum() == 8
past = np.lib.stride_tricks.sliding_window_view(loss[:-1], w)
other = y > np.quantile(past, p, axis=1, method="weibull")
assert (other.sum(), (other & wild).sum()) == (12, 9)
assert not (other[1:] & other[:-1]).any()
def knew(h):
    # twice the gain in log-likelihood when wild evenings have their own rate
    part = lambda k, n: k*np.log(k/n) + (n - k)*np.log(1 - k/n)
    lr = 2*(part((h & wild).sum(), wild.sum())
            + part((h & ~wild).sum(), (~wild).sum()) - part(h.sum(), len(h)))
    return chi2.sf(lr, 1)
assert knew(a) < 0.03 and knew(other) < 0.03 and knew(b) > 0.15
# the check loss of a line is the bracket, but for a term without the line
g = plain[0]
bracket = g + np.maximum(y - g, 0)/(1 - p)
check = np.where(y > g, p*(y - g), (1 - p)*(g - y))
assert np.allclose(check + (1 - p)*y, (1 - p)*bracket)
def worst_half(values, chances):
    left, total = 0.5, 0.0
    for v, c in sorted(zip(values, chances), reverse=True):
        take = min(left, c)
        total, left = total + take*v, left - take
    return total/0.5
assert worst_half([2], [1.0]) == 2 and worst_half([4, 0], [.25, .75]) == 2
assert worst_half([4, 2, 0], [.125, .5, .375]) == 2.5
```

=== codechallenge | financial-tail-risk-challenge | Count them, then ask who stands beside whom
skills: financial.value-at-risk
minutes: 13
level: applied

Here are the 14 crossings of the first recipe among 796 days. Test the count, then the order. Both tests compare log-likelihoods: twice the gap follows a χ² law with one degree of freedom if the line is honest.

For the count, compare the observed rate with 1 %, and give `lr_count` and `p_count`. For the order, let the chance of a crossing differ after a crossing (`after_hit`) and after any other day (`after_calm`). Compare these two rates with one common rate, and give `lr_order` and `p_order`.

```python starter
import numpy as np
from scipy.stats import chi2

days = 796
hits = np.zeros(days, dtype=int)
hits[[72, 105, 107, 115, 133, 483, 561, 562, 563, 611, 618, 734,
      776, 784]] = 1

def loglik(crossed, total, chance):
    # `crossed` of `total` days, each with the same chance
    calm = (total - crossed)*np.log(1 - chance)
    return calm + (crossed*np.log(chance) if crossed else 0)

count = hits.sum()
lr_count = ...
p_count = ...

before, now = hits[:-1], hits[1:]
after_hit = ...
after_calm = ...
lr_order = ...
p_order = ...
```

```python tests
x = hits.sum()
right = 2*(loglik(x, days, x/days) - loglik(x, days, 0.01))
assert np.isclose(lr_count, right), "count: the observed rate against 0.01"
assert np.isclose(p_count, chi2.sf(right, 1)), "p_count: chi2.sf(lr, 1)"
n1, n0 = before.sum(), (1 - before).sum()
k1, k0 = now[before == 1].sum(), now[before == 0].sum()
assert np.isclose(after_hit, k1/n1), "crossings among days after a crossing"
assert np.isclose(after_calm, k0/n0), "crossings among all other days"
right = 2*(loglik(k1, n1, k1/n1) + loglik(k0, n0, k0/n0)
           - loglik(k1 + k0, n1 + n0, (k1 + k0)/(n1 + n0)))
assert np.isclose(lr_order, right), "order: two rates against a common one"
assert np.isclose(p_order, chi2.sf(right, 1)), "p_order: chi2.sf(lr, 1)"
print(f"{x} crossings, 8 were promised: p = {p_count:.3f}")
print(f"after one {after_hit:.0%}, otherwise {after_calm:.1%}: "
      f"p = {p_order:.3f}")
```

```python solution
import numpy as np
from scipy.stats import chi2

days = 796
hits = np.zeros(days, dtype=int)
hits[[72, 105, 107, 115, 133, 483, 561, 562, 563, 611, 618, 734,
      776, 784]] = 1

def loglik(crossed, total, chance):
    calm = (total - crossed)*np.log(1 - chance)
    return calm + (crossed*np.log(chance) if crossed else 0)

count = hits.sum()
lr_count = 2*(loglik(count, days, count/days) - loglik(count, days, 0.01))
p_count = chi2.sf(lr_count, 1)

before, now = hits[:-1], hits[1:]
n1, n0 = before.sum(), (1 - before).sum()
k1, k0 = now[before == 1].sum(), now[before == 0].sum()
after_hit, after_calm = k1/n1, k0/n0
common = (k1 + k0)/(n1 + n0)
lr_order = 2*(loglik(k1, n1, after_hit) + loglik(k0, n0, after_calm)
              - loglik(k1 + k0, n1 + n0, common))
p_order = chi2.sf(lr_order, 1)
```

hint: `lr_count = 2*(loglik(count, days, count/days) - loglik(count, days, 0.01))`, and `chi2.sf(lr_count, 1)` is its p-value.
hint: `now[before == 1]` holds the days after a crossing. Its mean is `after_hit`.
hint: Two log-likelihoods with their own rates, less one with the common rate, doubled.
success: The count is just forgiven at 5 %, and the order is not: after a crossing, another was nine times as likely.

```python check
assert (round(p_count, 3), round(p_order, 3)) == (0.052, 0.021)
assert round(after_hit/after_calm) == 9
```

=== case | financial-tail-risk-case | The year the report passed
skills: financial.expected-shortfall, financial.value-at-risk
minutes: 9
level: applied

Google in 2007, 251 trading days, and three risk reports with a 99 % line and a shortfall each. Report A takes the last 250 days as they were. Report B scales them by the volatility of the evening. Report C is A with everything doubled, "to be on the safe side".

| 2007 | A | B | C |
|---|---|---|---|
| Crossings | 4 | 3 | 0 |
| Of these, on the day after another | 2 | 0 | 0 |
| Average line, % | 4.0 | 3.6 | 8.1 |
| Average score of the pair, low is good | 2.78 | 2.95 | 3.09 |

The supervisors' rule allows four crossings. All three reports are in the green zone.

step: What does the green light tell you about report A?
- [ ] That its line stood where it promised. :: A line with twice the promised rate gets the same light in 44 % of years.
- [x] Very little about where its line stood. :: With 2.5 crossings expected, a year can hardly tell 1 % from 2 %.
- [ ] That it is worse than C, which was never crossed. :: The light does not rank. And even an honest line goes uncrossed in 8 % of years.
explain: The light is a smoke alarm. It is silent in a sound house, and in many a smouldering one.

step: A was crossed on 20 July, and then on 8, 9 and 12 November. What do you conclude?
- [ ] November was unlucky, and such runs happen by chance. :: Drop four crossings on random days of a year. They follow one another like this in one year out of 1,750.
- [ ] Nothing: four crossings are four crossings. :: That is what the count says. A reader of the report lost money on three days running.
- [x] The line slept while the market changed. :: From 8 to 9 November it moved from 3.8 to 4.0 %. The line of B went from 4.0 to 5.4.
explain: Two of A's four crossings followed another, against two of the 246 other days. The test of the order gives a p-value of 0.0005, the count alone 0.38.

step: The score prefers A to B by 0.17. Do you follow it?
- [x] No, because one year is far too short for this contest. :: Over all 796 days the gap points the other way, 3.28 against 3.15, and even that is not settled.
- [ ] Yes. The score is fair, so the lower one is the better report. :: It is fair on average, over many days. This gap has a $t$ statistic of 0.4.
- [ ] No. Risk reports cannot be ranked by a score. :: A pair of line and shortfall can. It takes more than 251 days.
explain: A 99 % line is judged by a handful of days a year. A ranking by three or four days is a ranking by luck.

step: What do you write under the table?
- [ ] "All three reports passed the test of the year." :: True, and it hides everything the table shows.
- [x] "A passed the count and failed the order. B is preferred." :: The finding and the choice. Add that one year does not settle their scores.
- [ ] "C is chosen: not one crossing, so it is the most prudent." :: A line at 8 % is no forecast of the worst day in a hundred. It has the worst score, and it gives no news when a storm begins.
explain: Say which test failed and what the failure means for the next storm. The colour of the light is the least of it.

```python check
import numpy as np
import matplotlib.cbook as cbook
from scipy.signal import lfilter
from scipy.stats import binom, chi2
d = cbook.get_sample_data("goog.npz", np_load=True)["price_data"]
loss = -100*(d["close"][1:]/d["close"][:-1] - 1)
w, p = 250, 0.99
def pair(x):
    past = np.lib.stride_tricks.sliding_window_view(x[:-1], w)
    line = np.quantile(past, p, axis=1)
    far = past >= line[:, None]
    return np.array([line, (past*far).sum(1)/far.sum(1)])
s = np.sqrt(lfilter([1], [1, -0.94],
                    np.r_[loss[:30].var(), 0.06*loss**2]))[:-1]
A, B, day, y = pair(loss), pair(loss/s)*s[w:], d["date"][w + 1:], loss[w:]
m = (day >= np.datetime64("2007-01-01")) & (day < np.datetime64("2008-01-01"))
score = lambda v, e: (v + np.maximum(y[m] - v, 0)/(1 - p))/e + np.log(e)
rows, S = [], []
for v, e in (A[:, m], B[:, m], 2*A[:, m]):
    h = y[m] > v
    S.append(score(v, e))
    rows.append([h.sum(), (h[1:] & h[:-1]).sum(), round(v.mean(), 1),
                 round(S[-1].mean(), 2)])
assert m.sum() == 251
assert rows == [[4, 2, 4.0, 2.78], [3, 0, 3.6, 2.95], [0, 0, 8.1, 3.09]], rows
h = y > A[0]
assert [str(x) for x in day[m & h]] == ["2007-07-20", "2007-11-08",
                                       "2007-11-09", "2007-11-12"]
k = int(np.flatnonzero(day == np.datetime64("2007-11-08"))[0])
assert [round(x, 1) for x in (*A[0, k:k + 2], *B[0, k:k + 2])] == [3.8, 4.0,
                                                                4.0, 5.4]
ll = lambda k, n, c: (n - k)*np.log(1 - c) + k*np.log(c)
count = chi2.sf(2*(ll(4, 251, 4/251) - ll(4, 251, 0.01)), 1)
order = chi2.sf(2*(ll(2, 4, 0.5) + ll(2, 246, 2/246) - ll(4, 250, 4/250)), 1)
assert (round(count, 2), round(order, 4)) == (0.38, 0.0005)
g = S[0] - S[1]
u, n = g - g.mean(), len(g)
v = u @ u/n + 2*sum((1 - k/11)*(u[k:] @ u[:-k])/n for k in range(1, 11))
assert round(abs(g.mean()/np.sqrt(v/n)), 1) == 0.4 and n == 251
assert round(-g.mean(), 2) in (0.16, 0.17)
assert round(100*binom.pmf(0, 251, 0.01)) == 8
from math import comb
alike = (3*comb(248, 2) + comb(248, 1))/comb(251, 4)
assert 1740 < 1/alike < 1760, 1/alike
assert round(100*binom.cdf(4, 250, 0.02)) == 44
```

=== match | financial-tail-risk-match | Which number answers which question?
skills: financial.expected-shortfall
minutes: 5
level: applied

Six people ask about the same portfolio. Match each question to the number that answers it.

How much do I lose at least on the worst day in a hundred? => Value at risk at 99 %
And how much, on average, on those days? => Expected shortfall at 99 %
How far do my returns scatter, up and down alike? => The standard deviation
How far below an earlier top did the price fall, at worst? => The maximum drawdown
What if interest rates rise by three points tomorrow? => A stress test, which carries no probability
How bad can a day be that this record has not seen? => A tail law, fitted beyond a high line

=== quiz | financial-tail-risk-checkpoint | Two desks, one number each
skills: financial.expected-shortfall, financial.value-at-risk
minutes: 4
level: applied
variant: financial-tail-risk-checkpoint-v1

Two desks send you their expected shortfall every evening, and nothing else. After three years you want to know which desk forecasts better. What do you need?

- [ ] The average distance between their shortfall and the loss of the day :: On most days the loss has nothing to do with the shortfall. The desk with the smaller number would win.
- [ ] More years, because extreme days are rare :: No number of years helps: a shortfall alone has no fair score.
- [x] The line that belongs to each shortfall :: The pair of line and shortfall has a fair score, and each desk has one in its files.
- [ ] The number of days that were worse than their shortfall :: A desk can get that count right with a shortfall that is wrong.

hint: Which function is lowest at the line, with the shortfall as its height?
explain: The function G needs the line to deliver the shortfall. Ask both desks for the pair, and the score of the code lesson ranks them.
