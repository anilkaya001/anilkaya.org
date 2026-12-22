---
course: financial
module: factors-backtests
title: 5 · Factors, and the best of a thousand backtests
summary: What is left after the factors, and how much of it a search would have found in noise.
---

=== read | financial-factors-backtests-guide | The best of a thousand fools
skills: financial.risk-backtesting, financial.factor-models
minutes: 11
level: advanced
figure: ols/intervals

A thousand people toss a coin on the first day of every month. Heads, they hold the market. Tails, they bet against it. Nobody knows anything, and on average nobody earns anything.

After ten years, meet the best of them. The record shows a yearly Sharpe ratio, the average return over its spread, of 1.0. The $t$ statistic is 3.2. That sells a fund. Over the next ten years, expect zero.

Nobody cheated. The mistake is yours, if you ask how good this person is and not how many tossed. The picture of this lesson holds a hundred honest intervals for one truth, and six of them miss it. Show only the one that misses most, and you have a discovery.

| Strategies tried, none with skill | Median $t$ of the best | Its yearly Sharpe ratio over ten years | Chance that it passes $t = 3$ |
|---|---|---|---|
| 1 | 0 | 0 | 0.1 % |
| 10 | 1.50 | 0.47 | 1 % |
| 100 | 2.46 | 0.78 | 13 % |
| 1,000 | 3.20 | 1.01 | 74 % |

One formula links the two middle columns, and it is worth learning by heart: **$t$ is the yearly Sharpe ratio times the root of the years.** So honest skill is slow. A true ratio of 0.5 needs 16 years to reach a $t$ of 2.

::: statement The bar that luck sets
Let a strategy have $T$ independent monthly excess returns with Sharpe ratio $s$, skewness $\gamma_3$ and kurtosis $\gamma_4$. For large $T$ its estimate $\hat s$ is nearly normal around $s$, with standard error

$$ {#eq:se}
\se(\hat s) = \sqrt{\frac{1 - \gamma_3\,\hat s + \tfrac14(\gamma_4 - 1)\,\hat s^2}{T}}.
$$

If $N$ independent strategies have $s = 0$, the best estimate stays below $x/\sqrt T$ with chance $\Phi(x)^N$. Its median is

$$ {#eq:bar}
s_N = \Phi^{-1}\big(2^{-1/N}\big)\big/\sqrt T.
$$

The deflated Sharpe ratio is $\mathrm{DSR} = \Phi\big[(\hat s - s_N)/\se(\hat s)\big]$: the confidence that the true ratio lies above what luck alone would show.
:::

::: proof Both formulas in ten lines
*The error.* Write $z = (r - \mu)/\sigma$ for one return. Adding it to the sample moves the mean by $\sigma z/T$ and the variance by $\sigma^2(z^2 - 1)/T$. So it moves the ratio of the mean to the root of the variance by

$$
\frac1T\Big[\,z - \tfrac{s}{2}\,(z^2 - 1)\Big].
$$

The bracket has mean zero. Because $\E[z(z^2-1)] = \gamma_3$ and $\E[(z^2-1)^2] = \gamma_4 - 1$, its variance is $1 - s\gamma_3 + \tfrac14 s^2(\gamma_4 - 1)$. The estimate is an average of $T$ such pieces, which gives [eq:se]. The bracket is an [influence function](/lab/statistical-foundations-simulation-asymptotics/).

*The bar.* With $s = 0$ the error is $1/\sqrt T$. The best of $N$ lies below a level exactly when all of them do. They are independent, so the chances multiply: $\Phi(x)^N$. Set this to one half and solve for $x$.
:::

Bailey and López de Prado proposed the deflated ratio in 2014 [@bailey2014]. Their bar is the average best instead of the median one, which is nearly the same. Both lean on the normal law for the estimate. With ten years of months the truth is a shade harsher: the best of 1,000 passes $t = 3$ in 81 % of worlds, not in 74.

::: example Deflating a good record
Ten years, a yearly Sharpe ratio of 1.2, skewness −0.8, kurtosis 6. That is $\hat s = 0.346$ a month with an error of 0.109. Against zero the confidence is 99.9 %. If it is the best of 100 tries, the bar stands at 0.225 and 87 % are left. If it is the best of 1,000, 69 %.
:::

## The same game, played in public

For sixty years researchers have looked for traits that explain why some shares earn more. Hundreds have been published. Harvey, Liu and Zhu ask for a $t$ above 3.0 from the next one. They think that most claimed findings in financial economics are likely false [@harvey2016].

The field does not agree on what follows.

- Hou, Xue and Zhang rebuilt 452 patterns with little weight on the tiniest firms. 65 % of them miss even a $t$ of 1.96 [@hou2018].
- Chen and Zimmermann rebuilt 161 that were clear in their first papers. 98 % came out above 1.96 again [@chen2022].
- Jensen, Kelly and Pedersen judge all factors together, in 93 countries. The majority can be replicated, they say [@jensen2023].

What decides between them is not arithmetic. It is whether tiny firms count as much as large ones, and whether a hundred related factors are a hundred bets or thirteen.

So the question put to a new factor has changed. Feng, Giglio and Xiu ask what it adds to the hundreds before it. Most of the recent ones turned out redundant, and a few did not [@feng2020].

And what is left for you? McLean and Pontiff followed 97 patterns past the last year of their samples. Returns were 26 % lower out of sample, and 58 % lower after publication [@mclean2016].

::: pitfall A thousand tries before lunch
Twenty windows, ten thresholds and five stops make 1,000 strategies. The software runs them while you fetch coffee, and shows you one. Related tries count for fewer than independent ones, but nobody knows for how many. $N$ is the number you can check least. Ask for it first.
:::

::: aside When a machine does the searching
Gu, Kelly and Xiu let trees and neural networks forecast the returns of shares. In some cases these double the performance of the leading regressions, because they see how signals work together [@gu2020]. Such a machine tries more rules in a minute than a team in a year, and it keeps no count. Then no formula can set the bar. Only years that it never saw can judge it.
:::

::: practice Before you believe a backtest
- Write the rule down, with a date, before you look. What happens after that date is evidence.
- Print the number of tries beside $t$, and the deflated ratio beside the plain one.
- Regress the returns on the factors you could buy cheaply. Only the intercept is the strategy's own.
- Charge the costs of trading, at the size you mean to trade.
:::

```python check
import numpy as np
from scipy.stats import norm, t as student
rows = {1: (0, 0, 0.1), 10: (1.50, 0.47, 1), 100: (2.46, 0.78, 13),
        1000: (3.20, 1.01, 74)}
for N, told in rows.items():
    x = norm.ppf(2**(-1/N))
    got = round(x, 2), round(x/np.sqrt(10), 2), 100*(1 - norm.cdf(3)**N)
    assert got[:2] == told[:2] and abs(got[2] - told[2]) < 0.5, got
assert round(100*(1 - student.cdf(3, 119)**1000)) == 81
assert 0.5*np.sqrt(16) == 2
rng = np.random.default_rng(1)
best, after = [], []
for _ in range(150):
    market = 0.5 + 4.5*rng.normal(size=(240,))
    side = 2*rng.integers(0, 2, (1000, 240)) - 1
    r = side*market
    s = r[:, :120].mean(1)/r[:, :120].std(1)
    k = s.argmax()
    best.append(s[k])
    after.append(r[k, 120:].mean()/r[k, 120:].std())
assert abs(np.median(best)*np.sqrt(12) - 1.02) < 0.04
assert abs(np.median(best)*np.sqrt(120) - 3.2) < 0.13
assert abs(np.mean(after)*np.sqrt(12)) < 0.09
s, T = 1.2/np.sqrt(12), 120
se = np.sqrt((1 + 0.8*s + 5/4*s*s)/T)
assert (round(s, 3), round(se, 3)) == (0.346, 0.109)
bar = lambda N: norm.ppf(2**(-1/N))/np.sqrt(T)
dsr = [100*norm.cdf((s - bar(N))/se) for N in (1, 100, 1000)]
assert round(bar(100), 3) == 0.225
assert [round(d, 1) for d in dsr][:1] == [99.9]
assert [round(d) for d in dsr][1:] == [87, 69], dsr
assert 20*10*5 == 1000
```

=== interactive | financial-factors-backtests-lab | Meet the best of them again
skills: financial.risk-backtesting
minutes: 6
level: advanced
param: tries | Strategies tried | 10 to 1000 by 10 | 1000
param: years | Years of record | 2 to 30 by 1 | 10
param: skill | True yearly Sharpe ratio of every one | 0 to 1 by 0.1 | 0

Twenty thousand worlds. In each, the best of all records is chosen, and the same strategy then runs for as many years again. One hill shows the record that was presented. The other shows what came afterwards.

First say where the second hill will stand. Then give everybody a true ratio of 0.5, and lengthen the record to 30 years. Will the two hills meet?

```python
import numpy as np
import matplotlib.pyplot as plt
from scipy.special import ndtri

rng = np.random.default_rng(5)
tries, years, skill, worlds = {{tries}}, {{years}}, {{skill}}, 20000

# a yearly Sharpe ratio is estimated with this error
error = 1/np.sqrt(years)
# the largest of N uniform numbers is one of them to the power 1/N,
# and the normal quantile turns it into the best of N records
shown = skill + error*ndtri(rng.random(worlds)**(1/tries))
later = skill + error*rng.normal(size=worlds)

bins = np.linspace(-2.5, 4.5, 141)
plt.figure(figsize=(6, 3.7))
plt.hist(shown, bins=bins, color="C2", alpha=0.8, density=True,
         histtype="stepfilled", label="what was shown")
plt.hist(later, bins=bins, color="C1", alpha=0.8, density=True,
         histtype="stepfilled", label="what came")
plt.axvline(skill, color="C3", ls=":", label="the truth")
plt.legend()
plt.yticks([])
plt.xlabel("yearly Sharpe ratio")
print(f"shown: {np.median(shown):.2f}, "
      f"with a t of {np.median(shown)/error:.1f}")
print(f"later: {np.median(later):.2f}")
print(f"t above 3 in {np.mean(shown/error > 3):.0%} of the worlds")
```

The distance between the hills is made of luck, and it does not need fraud. It needs a search. A longer record closes it only slowly, with the root of the years. After 30 years a thousand equally good strategies still show a best of 1.1, where each of them is worth 0.5. Fewer tries close it as well, and they cost nothing.

```python check
best = lambda skill, years, tries: skill + ndtri(0.5**(1/tries))/years**0.5
assert round(best(0.5, 30, 1000), 1) == 1.1
assert round(best(0, 10, 1000), 2) == 1.01
```

=== code | financial-factors-backtests-worked | Does a view of the sea pay?
skills: financial.factor-models
minutes: 13
level: advanced

An invented market of 500 companies over 240 months. Companies with a larger market beta truly earn more: 0.5 % a month for each unit of beta. Some companies have a view of the sea. That earns nothing. But their fortunes move together: in some months all of them do well, in others badly.

You could throw all 120,000 returns into one regression on beta and the sea. Or do what Fama and MacBeth did in 1973 [@fama1973]. Run a small regression across the companies *every month*, and keep its slopes. Then treat the 240 slopes as your data:

$$
\hat\lambda = \frac1T\sum_{t=1}^{T}\hat\lambda_t, \qquad \se(\hat\lambda) = \frac{\text{spread of the } \hat\lambda_t}{\sqrt T}.
$$

Which of the two ways will find that the sea pays?

```python
import numpy as np
import matplotlib.pyplot as plt

rng = np.random.default_rng(9)
firms, months = 500, 240
beta = 1 + 0.4*rng.normal(size=firms)
sea = (rng.random(firms) < 0.4).astype(float)

def world(months, rng):
    market = 0.5 + 4.5*rng.normal(size=months)
    # the weather is shared by all firms at the sea, with mean zero
    weather = 2.0*rng.normal(size=months)
    own = 9*rng.normal(size=(months, firms))
    return market, np.outer(market, beta) + np.outer(weather, sea) + own

market, returns = world(months, rng)
# the betas as five earlier years would show them
before, old = world(60, np.random.default_rng(146))
before -= before.mean()
guess = before @ old/(before @ before)

known = True  # then try: False
X = np.column_stack([np.ones(firms), beta if known else guess, sea])

# one regression on all returns at once, with ordinary errors
once = np.linalg.solve(X.T @ X, X.T @ returns.mean(0))
left = returns - X @ once
s2 = (left**2).sum()/(firms*months - 3)
error_all = np.sqrt(np.diag(np.linalg.inv(X.T @ X))*s2/months)

# Fama and MacBeth: one regression a month, then average the slopes
slopes = np.linalg.lstsq(X, returns.T, rcond=None)[0]
average = slopes.mean(1)
error_fm = slopes.std(1, ddof=1)/np.sqrt(months)

print("                     beta    sea")
print("truth, % a month     0.50   0.00")
print("both ways            {1:.2f}   {2:.2f}".format(*average))
print("t, all at once       {1:4.1f}   {2:4.1f}".format(
    *(once/error_all)))
print("t, Fama-MacBeth      {1:4.1f}   {2:4.1f}".format(
    *(average/error_fm)))

plt.figure(figsize=(6, 3.7))
plt.vlines(np.arange(months), 0, slopes[2], color="C0", lw=1.6)
plt.axhline(average[2], color="C1")
plt.xlabel("month")
plt.ylabel("what the sea paid that month, %")
```

Both ways give the same slopes, because the companies are the same every month. They differ about how sure to be. The big regression believes that it saw 120,000 returns. It saw 240 months of weather, and says that the sea pays with a $t$ of 3.1. In 42 % of such worlds it would find a pay that is not there.

Look at the other column too. Beta truly pays, and Fama and MacBeth give it a $t$ of 1.8. Twenty years are short for a market that swings by 4.5 % a month.

The method has its own blind spots. It takes the months as independent, so slopes with a memory need an error that knows it. And here the betas were known. Set `known = False`, and they come from five earlier years instead. The premium shrinks from 0.54 to 0.38, because the noise in the betas swallows three tenths of it. Its $t$ hardly moves, so nothing warns you. Shanken showed in 1992 that the errors come out too small as well, and worked out the correction [@shanken1992]. Last, a factor that is left out bends the pay of those that stay. Giglio and Xiu showed in 2021 how to repair that [@giglio2021]. Fixed effects and clusters tell the same story in [panel data](/lab/panel-fixed-random-effects/).

```python check
assert np.allclose(once, average)
assert [round(a, 2) for a in average[1:]] == [0.54, 0.19]
assert [round(a, 1) for a in (once/error_all)[1:]] == [7.4, 3.1]
assert [round(a, 1) for a in (average/error_fm)[1:]] == [1.8, 1.5]
found = honest = 0
for seed in range(400):
    g = np.random.default_rng(1000 + seed)
    b, w = 1 + 0.4*g.normal(size=firms), 1.0*(g.random(firms) < 0.4)
    Z = np.column_stack([np.ones(firms), b, w])
    A = np.linalg.inv(Z.T @ Z)
    # the slopes and the residual spread, without the big matrix
    noise = 9*g.normal(size=(months, 3)) @ np.linalg.cholesky(A).T
    lam = noise.copy()
    lam[:, 1] += 0.5 + 4.5*g.normal(size=months)
    lam[:, 2] += 2.0*g.normal(size=months)
    gap = lam - lam.mean(0)
    s2 = 81 + np.einsum("ti,ij,tj->", gap, Z.T @ Z, gap)/(firms*months)
    t1 = lam.mean(0)[2]/np.sqrt(s2*A[2, 2]/months)
    t2 = lam.mean(0)[2]/(lam.std(0, ddof=1)[2]/np.sqrt(months))
    found += abs(t1) > 1.96
    honest += abs(t2) > 1.96
assert 0.36 < found/400 < 0.48 and honest/400 < 0.09, (found, honest)
kept = 0.16/(0.16 + 81/(60*4.5**2))
assert round(kept, 1) == 0.7
Z = np.column_stack([np.ones(firms), guess, sea])
each = np.linalg.lstsq(Z, returns.T, rcond=None)[0][1]
assert round(each.mean(), 2) == 0.38, each.mean()
assert round(each.mean()/each.std(ddof=1)*np.sqrt(months), 1) == 1.8
```

=== codechallenge | financial-factors-backtests-challenge | How much of it was luck?
skills: financial.risk-backtesting
minutes: 13
level: advanced

A strategy sells insurance: small gains in most months, and now and then a bad one. Here are ten years of its excess returns in per cent. The team tried 200 versions before this one.

Compute the monthly Sharpe ratio as `s` and its standard error as `se`, with the skewness and the kurtosis. Then find the bar that the best of 200 strategies without skill would reach in half of all worlds, as `bar`. Last, the deflated Sharpe ratio as `dsr`.

```python starter
import numpy as np
from scipy.stats import norm

rng = np.random.default_rng(30)
r = 1.0 + 1.4*rng.normal(size=120)
r[rng.random(120) < 0.04] -= 8
tries, T = 200, len(r)

z = (r - r.mean())/r.std()
skewness, kurtosis = np.mean(z**3), np.mean(z**4)
s = ...
se = ...
bar = ...
dsr = ...
```

```python tests
right = r.mean()/r.std()
assert np.isclose(s, right), "s: the mean over the spread, a month"
inside = 1 - skewness*right + (kurtosis - 1)/4*right**2
assert np.isclose(se, np.sqrt(inside/T)), "se: see the first formula"
assert np.isclose(bar, norm.ppf(2**(-1/tries))/np.sqrt(T)), "the bar: s_N"
assert np.isclose(dsr, norm.cdf((s - bar)/se)), "dsr: Phi of (s - bar)/se"
print(f"yearly Sharpe ratio {s*np.sqrt(12):.2f}, "
      f"skewness {skewness:.1f}, kurtosis {kurtosis:.0f}")
print(f"t as if the returns were normal    {s*np.sqrt(T):.1f}")
print(f"t with the shape of the returns    {s/se:.1f}")
print(f"confidence against the best of 200 {dsr:.0%}")
```

```python solution
import numpy as np
from scipy.stats import norm

rng = np.random.default_rng(30)
r = 1.0 + 1.4*rng.normal(size=120)
r[rng.random(120) < 0.04] -= 8
tries, T = 200, len(r)

z = (r - r.mean())/r.std()
skewness, kurtosis = np.mean(z**3), np.mean(z**4)
s = r.mean()/r.std()
se = np.sqrt((1 - skewness*s + (kurtosis - 1)/4*s**2)/T)
bar = norm.ppf(2**(-1/tries))/np.sqrt(T)
dsr = norm.cdf((s - bar)/se)
```

hint: Everything is monthly: `s = r.mean()/r.std()`. No factor of 12 is needed.
hint: `se = np.sqrt((1 - skewness*s + (kurtosis - 1)/4*s**2)/T)`.
hint: The median of the best is `norm.ppf(2**(-1/tries))/np.sqrt(T)`. Then compare `s` with it, in units of `se`.
success: A t of 3.7 became 2.7 when rare losses were allowed for, and 77 % when the search was.

```python check
assert round(s*np.sqrt(12), 2) == 1.17 and round(s*np.sqrt(T), 1) == 3.7
assert round(s/se, 1) == 2.7 and round(100*dsr) == 77, dsr
assert round(skewness, 1) == -1.9 and round(kurtosis) == 9
```

=== case | financial-factors-backtests-case | A pitch with four alphas
skills: financial.factor-models, financial.risk-backtesting
minutes: 9
level: advanced

A team offers your pension fund a strategy with ten years of record. *Alpha* is the intercept when its monthly excess returns are regressed on those of the factors named. It is what remains when every exposure has been paid for. A footnote says that 84 versions were tested.

| Excess returns regressed on | Alpha, % a month | t |
|---|---|---|
| nothing | 0.71 | 3.4 |
| the market | 0.55 | 2.9 |
| the market, size and value | 0.14 | 0.9 |
| the same, after 0.25 % of trading costs a month | −0.11 | −0.7 |

step: Which row says what the team itself adds?
- [ ] The first, because it is what you would have earned. :: You could have earned most of it by holding the market.
- [ ] The second: beating the market is the point. :: Part of the 0.55 is a reward for holding cheap and small firms, and funds sell that for little.
- [x] The third, before costs, and the fourth, after them. :: What the known factors do not explain is all that needs a team.
- [ ] None, since alphas always shrink when factors are added. :: They shrink when the factors were being held. True skill would stay.
explain: Adding size and value took 0.41 of the 0.55 away. The strategy held those factors and called it alpha.

step: The brochure prints the second row in bold: "t = 2.9". What do you make of the 84 versions?
- [ ] They do not matter, because the best version is the one on offer. :: That is exactly why they matter.
- [x] Luck alone gives the best of 84 as much in one case of seven. :: One minus Φ(2.9) to the power 84 is 15 %.
- [ ] They prove that the result is false, and that the team knew it. :: They lower the evidence. They do not turn it around.
- [ ] Multiply the p-value by 84, and it comes to 100 %. :: 84 times 0.0019 is 16 %. That is Bonferroni, close to the exact 15 %.
explain: A single honest test would put the chance at 0.2 %. The search multiplies it by nearly eighty.

step: The team offers more evidence. What would move you most?
- [ ] The same backtest on daily data, with 21 times as many returns :: The same years in smaller pieces hold the same luck.
- [ ] A version 85 that repairs the weak years :: It adds a try and removes evidence.
- [ ] A higher Sharpe ratio, reached with more borrowing :: Borrowing multiplies the return and the spread alike, and leaves the ratio alone.
- [x] Returns since the day on which the rule was fixed :: Nobody could have chosen the rule by looking at them.
explain: Evidence must come from data that had no part in the choice. Older years help too, if nobody can have seen them.

step: What do you write to the committee?
- [x] "After three known factors and costs, nothing is left." :: That is the finding, and it saves the fee: the exposures can be bought for less.
- [ ] "The strategy has a significant alpha of 0.55 % a month." :: Against the market alone, before costs, and as the best of 84.
- [ ] "The strategy is a fraud, and the footnote proves it." :: Nobody lied: the footnote is there. It is a good search with an honest table.
explain: Most disappointments in this trade need no villain. They need a search, a short memory of it, and one missing regression.

```python check
from scipy.stats import norm
assert round(100*(1 - norm.cdf(2.9)**84)) == 15
assert round(norm.sf(2.9), 4) == 0.0019 and round(100*84*norm.sf(2.9)) == 16
assert round(0.55 - 0.14, 2) == 0.41 and round(0.14 - 0.25, 2) == -0.11
```

=== match | financial-factors-backtests-match | Six alphas without skill
skills: financial.factor-models, financial.risk-backtesting
minutes: 6
level: advanced

Every one of these mistakes makes an alpha out of nothing, and each leaves its own trace. Match the mistake to the trace you would look for.

A factor was left out => The alpha melts when value joins the regression
The dead were left out => Not one fund in the database has ever closed
The future was let in => December accounts steer trades on the second of January
The bill rate was not subtracted => The intercept equals the bill rate times one minus beta
Prices were stale => Monthly returns repeat each other, and their spread is oddly small
The losers were not shown => Two hundred versions in the log file, one in the brochure

=== quiz | financial-factors-backtests-checkpoint | How long until you know?
skills: financial.risk-backtesting, financial.factor-models
minutes: 4
level: advanced
variant: financial-factors-backtests-checkpoint-v1

A manager is truly good, with a yearly Sharpe ratio of 0.5, and nobody had to search for this record. About how many years of returns does it take until you can expect a $t$ statistic of 3?

- [ ] 3 years :: After three years the expected t is 0.87. Many people without skill have a better one.
- [ ] 9 years :: That is three squared, for a ratio of 1. Here it is half of that, and the time grows with the square.
- [x] 36 years :: Three over 0.5 is six, and six squared is 36.
- [ ] Never, because markets are efficient :: This manager is good by assumption. The question is how long the noise hides it.

hint: The t statistic is the yearly ratio times the root of the years.
explain: The root of the years must be 3/0.5 = 6. That is a career, which is why track records settle so little and why a reason matters as much as a t.

```python check
assert (3/0.5)**2 == 36 and round(0.5*3**0.5, 2) == 0.87
```
