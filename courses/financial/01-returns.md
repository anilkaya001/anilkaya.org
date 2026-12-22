---
course: financial
module: returns
title: 1 · Returns and their toll
summary: Which return adds up over time, which across shares, and why an average return is so hard to know.
---

=== read | financial-returns-guide | Both sides lost
skills: financial.returns
minutes: 10
level: core
figure: financial/steps

On 2 November 2005 a share of Google closed at 379.68 dollars. On 13 October 2008 it closed at 381.02. Three years, and nothing gained.

Now think of two funds that followed it day by day. One paid twice the return that the share made each day. The other paid minus that return: a bet against the share, renewed every evening. Neither took a fee, and cash cost and earned nothing. One of two opposite bets should have won.

| 100 dollars on 2 November 2005 | became on 13 October 2008 |
|---|---|
| in the share | 100.35 |
| in the fund with twice each day's return | 69 |
| in the fund with minus each day's return | 67 |
| half in the share and half in cash, evened out every evening | 105 |

Both lost a third. The dull mixture won. Where did the money go?

Two days are enough to see it.

::: example Up a quarter, down a fifth
A share goes from 100 to 125 and back to 100. Its returns are +25 % and −20 %. The first fund makes 150, then loses 40 %: 90. The second falls to 75, then gains 20 %: 90. Nobody was wrong about the share. Both paid for its swing.
:::

## Two ways to write a return

The simple return is $R_t = P_t/P_{t-1} - 1$, where a dividend paid on day $t$ is added to $P_t$. The log return is $r_t = \ln P_t - \ln P_{t-1} = \ln(1 + R_t)$. On a quiet day they agree. A loss of 11.6 % is −12.3 % in logs, a gain of 20 % is 18.2. (The picture of this lesson draws its days in logs, and prints the worst of them as a simple loss.) Each of the two is made for one kind of sum.

::: statement What adds up, and what does not
Over time, log returns add: $\ln(P_T/P_0) = \sum_t r_t$. Across holdings, simple returns average: $R_p = \sum_i w_i R_i$, with $w_i$ the share of the money in holding $i$ at the start of the day.

The average log return is never above the average simple return, and for small returns

$$ {#eq:gap}
\bar r \approx \bar R - \tfrac12\,\overline{R^2}.
$$

A fund that pays $m$ times each day's return grows by

$$ {#eq:toll}
\ln\frac{V_T}{V_0} \approx m\sum_t r_t - \frac{m^2 - m}{2}\sum_t r_t^2 .
$$
:::

::: proof One expansion does it all
Add up $\ln P_t - \ln P_{t-1}$, and every price but the first and the last cancels. One dollar split into parts $w_i$ becomes $\sum_i w_i(1 + R_i) = 1 + \sum_i w_iR_i$. That gives the two sums.

For the rest use $\ln(1 + x) = x - \tfrac12x^2 + \dots$, which never exceeds $x$. With $x = R_t$, averaged over the days, that is [eq:gap].

The fund earns $\ln(1 + mR_t) \approx mR_t - \tfrac12m^2R_t^2$ on day $t$. Put in $R_t \approx r_t + \tfrac12r_t^2$ and drop higher powers: $m\,r_t - \tfrac12(m^2 - m)\,r_t^2$. Add up the days.
:::

Now read the table again. The share went nowhere, so the first sum is nearly zero. What remains is a toll. For $m = 2$ and for $m = -1$ the factor $m^2 - m$ is the same, namely 2. **Opposite bets pay the same toll.** The squared returns of these three years add up to 0.39, and $e^{-0.39}$ is 0.68. A third is gone. Investors call it volatility drag. (*Volatility* is their word for the standard deviation of returns. This course also calls it the spread.)

Who collects it? Both funds have to buy after a rise and sell after a fall, every evening, to keep their promise. The mixture with $m = \tfrac12$ does the reverse, and its factor is negative: it receives. Avellaneda and Zhang checked an exact form of [eq:toll] on 56 real funds, and it fits them very well [@avellaneda2010]. Real funds also pay for what they borrow and earn on their cash. With the bill rate of those years the first ends at 62 dollars and the second at 83.

## The average nobody earned

In the same three years the average daily return of the share was 0.027 %, which adds up to 6.7 % a year. A data sheet would print it: "average annual return 6.7 %". The share stood still. Both numbers are correct. The simple average says what one day brings on average, or what many shares bring in one day. The log average says what became of money that was left alone.

Across thousands of shares the gap becomes a canyon. Bessembinder followed all US shares since 1926. Over their lives most of them earned less than one-month Treasury bills. The best 4 % of the companies explain the whole net gain of the market [@bessembinder2018]. This course uses Google because its prices come with the software. It is a winner picked in hindsight, so never read its average as that of all shares.

::: pitfall Per cent, per year
A return of 0.15 may be 15 % or 0.15 %. Look at the spread of a column before you use it. Daily returns with a spread of 2 are in per cent, with 0.02 in decimals.
:::

::: practice Before the first regression
- Adjust prices for splits and dividends. A share split in three is not a crash.
- Add logs over time, and go back with the exponential at the end. Average simple returns across shares.
- Subtract the bill rate of the same days when you compare investments.
- Yearly numbers: 252 times the average day, and $\sqrt{252}$ times the daily spread. The root holds only if days are uncorrelated.
:::

```python check
import numpy as np
import matplotlib.cbook as cbook
d = cbook.get_sample_data("goog.npz", np_load=True)["price_data"]
day = d["date"]
a = int(np.flatnonzero(day == np.datetime64("2005-11-02"))[0])
b = int(np.flatnonzero(day == np.datetime64("2008-10-13"))[0])
P = d["close"][a:b + 1]
assert (P[0], P[-1]) == (379.68, 381.02)
R = P[1:]/P[:-1] - 1
r = np.log1p(R)
end = lambda m: 100*np.prod(1 + m*R)
assert [round(end(1), 2)] + [round(end(m)) for m in (2, -1, 0.5)] == [
    100.35, 69, 67, 105]
near = lambda m: 100*np.exp(m*r.sum() - (m*m - m)/2*(r**2).sum())
assert max(abs(near(m) - end(m)) for m in (2, -1, 0.5)) < 0.6
assert round(100*(r**2).sum()) == 39
assert (round(100*R.mean(), 3), round(25200*R.mean(), 1)) == (0.027, 6.7)
assert [round(100*np.log(x), 1) for x in (1 - 0.116, 1.2)] == [-12.3, 18.2]
assert abs(1.5*0.6 - 0.9) < 1e-12 and abs(0.75*1.2 - 0.9) < 1e-12
# the same with the bill rate of each quarter, for each day between closes
import statsmodels.api as sm
m = sm.datasets.macrodata.load_pandas().data
rate = dict(zip(zip(m["year"].astype(int), m["quarter"].astype(int)),
                m["tbilrate"]))
when = day[a:b + 1].astype("datetime64[M]").astype(int)
bill = np.array([rate[1970 + k//12, k % 12//3 + 1] for k in when[1:]])/100
bill = bill*np.diff(day[a:b + 1]).astype("timedelta64[D]").astype(int)/365
end = lambda m: 100*np.prod(1 + m*R + (1 - m)*bill)
assert (round(end(2)), round(end(-1))) == (62, 83), (end(2), end(-1))
```

=== interactive | financial-returns-lab | Too much of a good thing
skills: financial.returns
minutes: 7
level: core
param: m | What the fund pays, in times the return of the day | -1 to 4 by 0.5 | 2
param: start | First day of the money, in trading days since the start | 0 to 700 by 5 | 305

The dial opens on the three years of the first lesson. The share goes nowhere, and the fund with twice its return sinks.

First find the multiple that makes the most of a share that goes nowhere. Then set the start to 0. From its first day Google rose from 100 to 381 dollars. Surely more is better now? Find the best multiple, and then go past it.

```python
import numpy as np
import matplotlib.pyplot as plt
import matplotlib.cbook as cbook

m, start = {{m}}, {{start}}
d = cbook.get_sample_data("goog.npz", np_load=True)["price_data"]
# the prices up to 13 October 2008
price = d["close"][start:1046]
R = price[1:]/price[:-1] - 1

share = 100*np.r_[1, np.cumprod(1 + R)]
fund = 100*np.r_[1, np.cumprod(1 + m*R)]

print(f"from {d['date'][start]} to {d['date'][1045]}")
print(f"100 in the share: {share[-1]:.0f}")
print(f"100 in the fund:  {fund[-1]:.0f}")
print(f"average a year: share {25200*R.mean():.0f} %, "
      f"fund {m*25200*R.mean():.0f} %")

plt.figure(figsize=(6, 3.7))
plt.plot(share, color="C0", label="the share")
plt.plot(fund, color="C1", label="the fund")
plt.axhline(100, color="C3", ls=":")
plt.yscale("log")
low, high = fund.min()/1.5, max(fund.max(), share.max())*1.5
marks = [k*10**e for e in (1, 2, 3, 4) for k in (1, 2, 5)]
marks = [k for k in marks if low < k < high]
plt.yticks(marks, [f"{k:,}" for k in marks])
plt.minorticks_off()
plt.legend()
plt.xlabel("trading days")
plt.ylabel("dollars")
```

In the flat years half the return is best: 105. Over the whole record three times the return is best, and 100 dollars become 982. Four times makes 661. The average return of the fund goes on rising with every step of the dial. The money does not: beyond the top of the hill, a larger average buys less.

The formula of the last lesson has its top at the average return over the average square: 2.7 here, where the exact answer is 2.8. Kelly asked in 1956 which stakes let a gambler's money grow fastest [@kelly1956], and this multiple carries his name. Nobody could have known the 2.8 on the first day, and the next lesson shows how little even four years tell.

```python check
P = d["close"][:1046]
def money(m, start):
    R = P[start + 1:]/P[start:-1] - 1
    return 100*np.prod(1 + m*R)
steps = np.arange(-1, 4.01, 0.5)
flat, all_ = [[money(m, s) for m in steps] for s in (305, 0)]
assert steps[np.argmax(flat)] == 0.5 and round(max(flat)) == 105
assert steps[np.argmax(all_)] == 3 and round(max(all_)) == 982
assert round(money(4, 0)) == 661 and round(P[-1]) == 381
every = P[1:]/P[:-1] - 1
assert round(every.mean()/(every**2).mean(), 1) == 2.7
fine = np.arange(1, 5, 0.01)
ends = [np.log1p(m*every).sum() for m in fine]
assert round(fine[np.argmax(ends)], 1) == 2.8
```

=== code | financial-returns-worked | Look as often as you like
skills: financial.returns
minutes: 14
level: core

From August 2004 to October 2008 Google's log return was 32 % a year on average. How sure is that number? You could look once a day, once a week, or once a month. More looks give more data, and more data should give a smaller error.

Say before you run it: how much smaller is the error of the average with 1,045 daily returns than with 55 returns of nineteen days?

```python
import numpy as np
import matplotlib.pyplot as plt
import matplotlib.cbook as cbook

d = cbook.get_sample_data("goog.npz", np_load=True)["price_data"]
# logs in per cent, to 13 October 2008: 1,045 = 5 x 11 x 19 returns
p = 100*np.log(d["close"][:1046])

def yearly(x, every):
    # average and volatility a year, each with its standard error
    n, times = len(x), 252/every
    sd = x.std(ddof=1)
    kurtosis = np.mean((x - x.mean())**4)/x.var()**2
    vol = sd*np.sqrt(times)
    return (x.mean()*times, sd/np.sqrt(n)*times,
            vol, vol*np.sqrt((kurtosis - 1)/(4*n)))

print("in % a year, each with its standard error")
print("every    looks       average   volatility")
for every in (1, 5, 11, 19):
    x = np.diff(p[::every])
    mean, error, vol, vol_error = yearly(x, every)
    print(f"{every:2d} days{len(x):7,d}{mean:7.1f} ± {error:.1f}"
          f"{vol:7.1f} ± {vol_error:.1f}")

# what was known after each day, from the daily returns so far
x = np.diff(p)
days = np.arange(60, len(x) + 1, 5)
known = np.array([yearly(x[:n], 1) for n in days]).T
plt.figure(figsize=(6, 3.7))
for (value, error), colour, name in [(known[:2], "C1", "average"),
                                     (known[2:], "C0", "volatility")]:
    plt.plot(days/252, value, color=colour, label=name)
    plt.fill_between(days/252, value - 1.96*error, value + 1.96*error,
                     color=colour, alpha=0.2, lw=0)
plt.ylim(-60, 220)
plt.legend()
plt.xlabel("years of record")
plt.ylabel("% a year")
```

Not smaller at all. The average itself does not change by a hair either, and here is why. Log returns add up to the last log price less the first, whatever lies between. **Two prices decide, however often you look.**

So the error depends on the years only:

$$
\text{error} = \frac{\text{yearly volatility}}{\sqrt{\text{years}}} = \frac{37.4}{\sqrt{4.15}} = 18.4 .
$$

Four years of Google fit every true average between −4 and 68 % a year. For an error of 2 points you would need 350 years. Even a broad market with a volatility of 16 % needs 64 years.

## Riskier in the long run

That error does not stay in the report. Invest for $k$ years on the strength of a record of $T$ years. The swings to come have a variance of $k\sigma^2$, with $\sigma$ the yearly volatility. But the unknown average is the same in each of these years, so its error counts $k$ times over, and adds $k^2\sigma^2/T$. Between the growth that comes and the growth that the record promised lies a gap with the variance

$$
k\,\sigma^2\Big(1 + \frac{k}{T}\Big).
$$

**Invest for as long as your record is, and the unknown average weighs as much as all the swings to come.** Common wisdom has it that shares are calmer over long horizons. Pástor and Stambaugh did the whole sum in 2012 with two centuries of data. For an investor they found shares substantially more volatile in the long run [@pastor2012].

## What more looks do buy

Volatility is the opposite, as the narrow band in the picture shows. (It is drawn as if days were strangers. Wild days keep company, as the next module shows, and then the error is about 3 points and not 1.8. That is still far from 18.) Each look adds knowledge, and with looks inside the day it can almost be [seen](/lab/financial-econometrics-risk-factor-models/#financial-realised-idea). That is why the rest of this course forecasts risk and hardly ever return.

```python check
rows = [yearly(np.diff(p[::k]), k) for k in (1, 5, 11, 19)]
assert all(round(q[0], 1) == 32.2 for q in rows)
assert [round(q[1]) for q in rows] == [18, 18, 18, 19]
assert [round(q[3], 1) for q in rows] == [1.8, 2.4, 3.0, 3.2]
mean, error, vol, _ = rows[0]
assert (round(error, 1), round(vol, 1)) == (18.4, 37.4)
assert abs(vol/np.sqrt(1045/252) - 18.4) < 0.06
assert (round(mean - 1.96*error), round(mean + 1.96*error)) == (-4, 68)
assert 345 < (vol/2)**2 < 355 and (16/2)**2 == 64
# the error of the volatility once more, with 20 to 60 days of memory
u = np.diff(p)
u = (u - u.mean())**2
s2, u, n = u.mean(), u - u.mean(), len(u)
wide = []
for lags in (20, 60):
    v = u @ u/n + 2*sum((1 - k/(lags + 1))*(u[k:] @ u[:-k])/n
                        for k in range(1, lags + 1))
    wide.append(vol*np.sqrt(v/n)/(2*s2))
assert 2.4 < wide[0] < wide[1] < 3.1, wide
g = np.random.default_rng(4)
record, future = g.normal(size=(200000, 4)), g.normal(size=(200000, 10))
miss = future.sum(1) - 10*record.mean(1)
assert abs(miss.var()/(10*(1 + 10/4)) - 1) < 0.02
```

=== codechallenge | financial-returns-challenge | One dollar in Treasury bills
skills: financial.returns
minutes: 12
level: core

In early 1959 somebody puts one dollar into three-month US Treasury bills, and renews them every quarter until the autumn of 2009. `rate` is the bill rate in per cent a *year*, `cpi` the price level at the end of each quarter.

Give `bill`, the simple return of each of the 202 quarters. Money put aside at the end of one quarter earns a fourth of that quarter's rate in the next. Give `real`, the return in goods: what the money buys afterwards, over what it bought before, less one. Then `dollars` and `goods`, what the one dollar became in dollars and in goods.

```python starter
import numpy as np
import statsmodels.api as sm

data = sm.datasets.macrodata.load_pandas().data
rate, cpi = data["tbilrate"].values, data["cpi"].values

rise = cpi[1:]/cpi[:-1] - 1    # of prices, in each quarter
bill = ...
real = ...
dollars = ...
goods = ...
```

```python tests
assert np.shape(bill) == (202,), "202 quarters: the last rate is never used"
assert np.allclose(bill, rate[:-1]/100/4), "per cent, per year, one lag"
right = (1 + rate[:-1]/400)/(1 + rise) - 1
assert np.allclose(real, right), "real: a ratio of two growth factors"
assert np.isclose(dollars, np.prod(1 + rate[:-1]/400)), "compound it"
assert np.isclose(goods, dollars*cpi[0]/cpi[-1]), "goods: compound real"
growth = 100*np.log(goods)/(202/4)
print(f"one dollar became {dollars:.2f}")
print(f"what cost one dollar costs {cpi[-1]/cpi[0]:.2f}")
print(f"in goods {goods:.2f}, a growth of {growth:.1f} % a year")
bad = data["year"].values[1:]
bad = (bad >= 1972) & (bad <= 1980)
print(f"from 1972 to 1980: {100*(np.prod(1 + real[bad]) - 1):.0f} %")
```

```python solution
import numpy as np
import statsmodels.api as sm

data = sm.datasets.macrodata.load_pandas().data
rate, cpi = data["tbilrate"].values, data["cpi"].values

rise = cpi[1:]/cpi[:-1] - 1
bill = rate[:-1]/100/4
real = (1 + bill)/(1 + rise) - 1
dollars = np.prod(1 + bill)
goods = np.prod(1 + real)
```

hint: Divide by 100 for the per cent, and by 4 for the year.
hint: The rate of one quarter pays in the next: `rate[:-1]` belongs to `rise`.
hint: `real = (1 + bill)/(1 + rise) - 1`, and `np.prod(1 + bill)` compounds.
success: Half a century of the safest investment there is, and at the end it bought less than twice as much.

```python check
assert (round(dollars, 2), round(goods, 2)) == (14.48, 1.94)
```

=== case | financial-returns-case | Four averages of one file
skills: financial.returns
minutes: 9
level: applied

An invented market of 500 shares, followed for ten years. A share that has lost four fifths of its value goes under, and its last month costs 60 % of what was left. 136 of the 500 end that way.

You want to know what a portfolio earned that held every living share in equal parts, evened out each month. An assistant brings you four versions of its average return.

| Version | How it was made | Average return, % a year |
|---|---|---|
| A | the 364 shares that still exist, "a file without gaps" | 13.0 |
| B | all 500, where the last month of a lost share is empty | 7.7 |
| C | all 500, last months filled in, average of log returns | −5.1 |
| D | all 500, last months filled in, average of simple returns | 5.7 |

step: The assistant recommends A, because it is complete. What does it measure?
- [ ] The market, a little less exactly than 500 shares would. :: The 136 are not missing at random. They are missing because they failed.
- [ ] The market without its noise, now that the gaps are gone. :: What was removed is loss and not noise.
- [x] A portfolio that nobody could have bought. :: It belongs to an investor who knew ten years ago which shares would survive.
explain: A file of what exists today is a file of winners. The gap to D is 7.3 points a year.

step: B uses every share. Why is it still two points too high?
- [x] Because the empty months are the worst ones. :: The month in which a share goes under is the one that nobody writes down.
- [ ] By chance: empty months cancel out only in the long run. :: They would if they were empty by chance.
- [ ] Because 500 shares are too few for an average. :: The error of such a file does not have a direction. This one does.
explain: Shumway looked into the standard file of US shares in 1997. For most shares that had vanished for bad reasons the last return was missing, and what was missing was large. [@shumway1997]

step: "Log returns are better behaved", says the assistant about C. What do you answer?
- [ ] C is right, because it is the most careful number. :: A number is not right because it is low.
- [x] Logs add over time, and this is an average over shares. :: The investor's month is the average of simple returns. Half the variance is lost on the way to logs, here nearly eleven points a year.
- [ ] The log should be taken after the average over ten years. :: It is the averaging over shares that must come before any log.
explain: The log average tells how a typical single share fared. The investor held all of them, and had the average.

step: D is right: it is the portfolio's average month, times twelve. So what did 100 dollars become in these ten years?
- [ ] 174, because the money grew by 5.7 % a year. :: The average of the months is not the growth. The portfolio swings too, and its swings cost a point a year.
- [ ] 76, which is what 100 dollars in the share in the middle became. :: That is one share picked at random. The portfolio held them all.
- [x] 158: average over shares first, then add the logs of the months. :: Each month a simple average across, then logs along time. That is a growth of 4.7 % a year.
explain: Two averages, in the right order. The 76 belongs in the report as well: most single shares lost, and a few winners carried the rest. That is Bessembinder's finding in a small world.

```python check
import numpy as np
g = np.random.default_rng(3)
T, N = 120, 500
R = 0.007 + 0.04*g.normal(size=(T, 1)) + 0.12*g.normal(size=(T, N))
R = np.maximum(R, -0.9)
worth, alive = np.ones(N), np.ones(N, bool)
full = np.full((T, N), np.nan)
file = full.copy()
for t in range(T):
    under = alive & (worth < 0.2)
    r = np.where(under, -0.6, R[t])
    full[t, alive] = r[alive]
    file[t, alive & ~under] = r[alive & ~under]
    worth, alive = worth*(1 + r), alive & ~under
year = lambda x: round(1200*np.nanmean(np.nanmean(x, 1)), 1)
told = [year(full[:, alive]), year(file), year(np.log1p(full)), year(full)]
assert told == [13.0, 7.7, -5.1, 5.7], told
assert (~alive).sum() == 136
assert round(told[0] - told[3], 1) == 7.3 and round(told[1] - told[3]) == 2
assert 10.5 < told[3] - told[2] < 11
end = np.prod(1 + np.nan_to_num(full), 0)
assert round(100*np.median(end)) == 76 and np.mean(end > 1) < 0.5
money = 100*np.exp(np.log1p(np.nanmean(full, 1)).sum())
assert round(money) == 158 and round(100*1.057**10) == 174, money
assert round(100*((money/100)**0.1 - 1), 1) == 4.7
```

=== match | financial-returns-match | Six sentences, six mistakes
skills: financial.returns
minutes: 5
level: core

Every one of these sentences was written by somebody with correct data. Match each to what went wrong.

"Plus 50 %, then minus 50 %: we are back where we began." => Returns were added where growth multiplies
"The 40 logs average −1 %, so the portfolio lost money." => Logs were averaged across shares
"The share fell by two thirds overnight, so we sold it." => A split was taken for a crash
"One dollar in bills became 14, so savers grew rich." => Nobody divided by the rise of prices
"Our fund made 9 % last year, so its manager is good." => Neither bills nor the market were subtracted
"With 24 million returns, one a second, the average is exact." => Looks were counted where years count
