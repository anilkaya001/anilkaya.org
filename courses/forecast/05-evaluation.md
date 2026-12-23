---
course: forecast
module: evaluation
title: 5 · Rolling evaluation, and how the future leaks in
summary: Try every forecast on days it had not seen, and prove that it had not seen them.
---

=== read | forecast-evaluation-guide | How to predict pure chance
skills: forecast.rolling-evaluation, forecast.forecast-diagnostics
minutes: 12
level: advanced
figure: forecast/promise

Take a price that is pure chance. Each day it goes up or down by a random amount. Nobody can forecast it, so an honest test must say: right half of the time.

Now add a harmless step. Prices are noisy, so smooth them first. Each day becomes the average of itself and its two neighbours. Then a rule: if the smooth line stands above today's price, expect a rise.

| What the rule compares with today's price | Directions right | R² for the next change |
|---|---|---|
| The average of yesterday, today and tomorrow | 75 % | 0.50 |
| The average of nine days, with today in the middle | 67 % | 0.27 |
| The average of the last three days | 50 % | 0.00 |

The rule has learned nothing about chance. One of the two neighbours was tomorrow.

Nobody writes tomorrow into a model on purpose. It comes in with a step that looks like tidying up: a centred average, a seasonal adjustment, a trend drawn through the whole record. This is a **leak**, and it has a formula.

::: statement What a test on past data measures
Let $I_t$ be all that was known at time $t$. Let $m_t = \E[y_{t+1} \mid I_t]$ be the best forecast it allows, and $\varepsilon_{t+1} = y_{t+1} - m_t$ the shock still to come, with variance $\sigma^2$. Then for any forecast $f_t$ with a finite variance

$$ {#eq:leak}
\E(y_{t+1} - f_t)^2 = \sigma^2 + \E(m_t - f_t)^2 - 2\Cov(\varepsilon_{t+1}, f_t).
$$

If $f_t$ uses nothing outside $I_t$, the last term is zero.
:::

Read it from left to right. Every forecaster pays for the noise. An honest one also pays for the distance to the best forecast. Only a leak can bring money back. **A leak is a covariance between a forecast and a shock that had not happened yet.**

The formula also says what the errors of a good forecast look like. If $f_t = m_t$, the errors are the shocks, and nothing known at $t$ can explain them. So errors that can be predicted say that something was left behind. Errors that are too small say that something was smuggled in.

::: proof The formula, and the smoothed price
Write $y_{t+1} - f_t = \varepsilon_{t+1} + (m_t - f_t)$ and square. The cross term has mean $2\E[\varepsilon_{t+1}m_t] - 2\E[\varepsilon_{t+1}f_t]$. Given $I_t$ the shock has mean zero and $m_t$ is a known number, so the first part is zero. The shock has mean zero overall, so the second part is $-2\Cov(\varepsilon_{t+1}, f_t)$. If $f_t$ is known at $t$, it vanishes for the same reason as the first.

Now the price. Let $s$ be the average of the $2m+1$ days around today, minus today. The change of tomorrow stands in the $m$ days after today, so it enters $s$ with weight $m/(2m+1)$. The change of the day after enters with $(m-1)/(2m+1)$, and so on, and the past does the same. With changes of variance 1,

$$
\begin{aligned}
\Var(s) &= \frac{2\sum_{j=1}^{m} j^2}{(2m+1)^2} = \frac{m(m+1)}{3(2m+1)}, \\
R^2 &= \frac{m^2/(2m+1)^2}{\Var(s)} = \frac{3m}{(m+1)(2m+1)}.
\end{aligned}
$$

For $m = 1$ that is one half, for $m = 4$ it is 0.27. With normal changes the signs agree with chance $\tfrac12 + \arcsin(R)/\pi$. For $m = 1$ that is $\tfrac12 + \tfrac14$.
:::

## Go back, and stand there

The cure is a discipline. Stand at one quarter in the past. Cut the file there. Do everything again with what is left: the smoothing, the choice of lags, the scale, the fit. Write the forecast down, move one quarter on, and repeat. This is a **rolling origin** [@tashman2000]. The picture shows one: each of its hundred forecasts saw only the days before it.

What comes out is not the quality of one model. It is the quality of your routine, choices included, at the sample sizes it had.

::: example The gap that knew the future
Will American output grow fast over the coming year? A popular signal is the gap between output and its trend. Draw the trend as a nine-quarter average centred on today. From 1975 on the gap explains 37 % of the growth over the next year. Draw it through the last nine quarters instead, and it explains 0 %.

That is no invention of this course. Orphanides and van Norden found that later revisions of the output gap are as large as the gap itself. The main cause is not the revised data. It is the end of the trend, which bends once the following years are known [@orphanides2002].
:::

## Must time always run forwards?

[Cross-validation](/lab/maximum-likelihood-numerical-econometrics/#mle-penalised-shrink) hides a random tenth of the rows and predicts it from the rest. With quarters in a row, the rest holds the quarter before and the quarter after. Predict the growth of the next year from the most similar quarter on file. Shuffled folds give an R² of 0.43, a rolling origin −0.13.

There is another side. A rolling origin uses each year once and throws away much of a short record. Bergmeir, Hyndman and Koo show that for a purely autoregressive model, ordinary cross-validation is allowed as long as the errors are uncorrelated [@bergmeir2018]. So if nothing is left in the errors, shuffling does no harm. If in doubt, go forwards.

::: pitfall Honest code, dishonest data
Today's file is not the file of 1975. Output is revised for years, and seasonal factors are computed from the whole record. A forecast that reads them has read the future, however clean the loop. Croushore and Stark therefore collected the American figures as they were published at the time [@croushore2001]. Every trial in this course uses today's file. That is its limit, and it may flatter every one of the forecasters.
:::

::: practice Before you believe a trial
- Give each forecast a file that ends at its origin. A function that receives the whole series can peek.
- Overwrite everything after the origin with nonsense and run again. A forecast that moves had seen it.
- For growth over the next four quarters, the last three rows before the origin have no outcome yet. Leave them out of the fit.
- Fix the benchmark, the horizon, the loss and the first origin before you look. "Same as last time" belongs in every table.
- To compare over many series, divide each error by the usual error of "same as last time" in the past. Errors in per cent break down when a month sells nothing [@hyndman2006].
:::

Such leaks are not a beginner's mistake. In 2023 Kapoor and Narayanan surveyed the fields that use machine learning. They found leaks in 17 of them, affecting 294 papers [@kapoor2023].

The newest leak has no column at all. A language model that is asked in 2025 to forecast 2019 has read the newspapers of 2020. Lopez-Lira, Tang and Zhu find that telling it to respect the date does not help, and neither does hiding names and dates [@lopezlira2025]. Judge such a model only on days after its training ended. Models trained on thousands of public series owe you the same answer. The makers of Chronos report it apart: how well it does on series from its training, and how well on new ones [@ansari2024].

```python check
import numpy as np
import statsmodels.api as sm
rng = np.random.default_rng(1)
def rule(e, back, ahead):
    y = np.cumsum(e)
    w = back + ahead + 1
    s = np.convolve(y, np.ones(w)/w, "valid") - y[back:len(y) - ahead]
    nxt = e[back + 1:len(y) - ahead + 1]
    s = s[:len(nxt)]
    right = np.mean(np.sign(s) == np.sign(nxt))
    return right, np.corrcoef(s, nxt)[0, 1]**2
e = rng.normal(size=400000)
a, r = rule(e, 1, 1)
assert abs(a - 0.75) < 0.004 and abs(r - 0.5) < 0.006, (a, r)
a, r = rule(e, 4, 4)
assert abs(a - 0.67) < 0.006 and abs(r - 0.27) < 0.006, (a, r)
a, r = rule(e, 2, 0)
assert abs(a - 0.5) < 0.004 and r < 0.0001, (a, r)
for m, told in ((1, 0.5), (4, 0.27)):
    assert round(3*m/((m + 1)*(2*m + 1)), 2) == told
d = sm.datasets.macrodata.load_pandas().data
out = 100*np.log(d["realgdp"])
when = (d["year"] + (d["quarter"] - 1)/4).to_numpy()
target, n = (out.shift(-4) - out).to_numpy(), len(out)
Z = np.column_stack([out - out.shift(4), d["tbilrate"], d["unemp"]])
ok = np.flatnonzero(~np.isnan(Z).any(1) & ~np.isnan(target))
Z = (Z - np.nanmean(Z, 0))/np.nanstd(Z, 0)
def nearest(seen, t):
    return target[seen[((Z[seen] - Z[t])**2).sum(1).argmin()]]
def r2(a, f, base):
    return 1 - np.sum((a - f)**2)/np.sum((a - base)**2)
f = np.zeros(n)
for fold in np.array_split(np.random.default_rng(1).permutation(ok), 10):
    seen = np.setdiff1d(ok, fold)
    f[fold] = [nearest(seen, t) for t in fold]
assert round(r2(target[ok], f[ok], target[ok].mean()), 2) == 0.43
T = [t for t in range(n - 4) if when[t] >= 1975]
g = np.array([nearest(ok[ok <= t - 4], t) for t in T])
base = np.array([target[ok[ok <= t - 4]].mean() for t in T])
assert round(r2(target[T], g, base), 2) == -0.13
```

=== interactive | forecast-evaluation-lab | Let a little of tomorrow in
skills: forecast.rolling-evaluation
minutes: 6
level: advanced
param: ahead | Days of the future in the average | 0 to 8 by 1 | 0
param: back | Days of the past in the average | 1 to 8 by 1 | 1

Two thousand days of a price that is pure chance. The signal is the average around today, minus today's price. Each dot is one day: the signal, and the change that came next.

With no future in the average the cloud says nothing. Leave the past at one day and let in one day of the future. Then guess before you go on: how many days of the future make the worst leak?

```python
import numpy as np
import matplotlib.pyplot as plt

rng = np.random.default_rng(2)
ahead, back, n = int({{ahead}}), int({{back}}), 2000
change = rng.normal(size=n + 20)
price = np.cumsum(change)

today = np.arange(10, n + 10)
window = [price[today + k] for k in range(-back, ahead + 1)]
signal = np.mean(window, axis=0) - price[today]
then = change[today + 1]

r = np.corrcoef(signal, then)[0, 1]
right = np.mean(np.sign(signal) == np.sign(then))
print(f"directions right {right:.0%}")
print(f"R2 for the next change {r*r:.2f}")

plt.figure(figsize=(6, 3.7))
plt.plot(signal, then, "o", color="C0", ms=2.5, alpha=0.6)
slope = r*then.std()/signal.std()
x = np.array([signal.min(), signal.max()])
plt.plot(x, then.mean() + slope*(x - signal.mean()), color="C1")
plt.axhline(0, color="C3", lw=0.8)
plt.xlabel("signal: average minus today's price")
plt.ylabel("change on the next day")
```

Two, with one day of the past. The R² goes from 0.50 with one day of the future to 0.67, because tomorrow's change stands in both of them. After that it falls, and with eight days it is about 0.31. Tomorrow has become one voice among many. So a leak need not be large to do harm. A day or two is enough.

```python check
def tried(ahead, back):
    w = [price[today + k] for k in range(-back, ahead + 1)]
    s = np.mean(w, axis=0) - price[today]
    return np.corrcoef(s, then)[0, 1]**2, np.mean(np.sign(s) == np.sign(then))
assert tried(0, 1)[0] < 0.005 and abs(tried(0, 1)[1] - 0.5) < 0.03
assert tried(1, 1)[0] > tried(4, 4)[0] > tried(8, 8)[0] > 0.1
# along the reader's slider, one day of the past: ahead^2 over the squares
line = [tried(a, 1)[0] for a in range(1, 9)]
true = [a*a/(sum(k*k for k in range(1, a + 1)) + 1) for a in range(1, 9)]
assert [round(true[k], 2) for k in (0, 1, 7)] == [0.5, 0.67, 0.31]
assert np.allclose(line, true, atol=0.03) and np.argmax(line) == 1
assert line[1] > line[0] > line[7]
assert abs(tried(1, 1)[0] - 0.5) < 0.03 and tried(1, 1)[1] > 0.73
```

=== code | forecast-evaluation-worked | A year ahead, as if by magic
skills: forecast.rolling-evaluation
minutes: 11
level: advanced

How fast will the American economy grow over the next four quarters? You know the result: the gap to a centred trend explains 37 % of it, the gap to a trend of the last nine quarters nothing. Here is the code that found it. It also counts how often a forecast stood on the right side of the usual growth.

Its loop is honest. Each regression uses only outcomes that were known at its origin. So the future must come in somewhere else. Find the line before you run it.

```python
import numpy as np
import matplotlib.pyplot as plt
import statsmodels.api as sm

# United States, quarters from 1959 to 2009
d = sm.datasets.macrodata.load_pandas().data
when = (d["year"] + (d["quarter"] - 1)/4).to_numpy()
output = 100*np.log(d["realgdp"])
to_come = (output.shift(-4) - output).to_numpy()

gaps = {
    "trend centred on today":
        (output - output.rolling(9, center=True).mean()).to_numpy(),
    "trend of the last nine":
        (output - output.rolling(9).mean()).to_numpy(),
}

def trial(gap):
    origins, said, usual = [], [], []
    for t in range(len(gap) - 4):
        if when[t] < 1975 or np.isnan(gap[t]):
            continue
        # growth from quarter s to s + 4 is known only if s + 4 <= t
        s = np.arange(8, t - 3)
        slope, level = np.polyfit(gap[s], to_come[s], 1)
        origins.append(t)
        said.append(level + slope*gap[t])
        usual.append(to_come[s].mean())
    return np.array(origins), np.array(said), np.array(usual)

plt.figure(figsize=(6, 3.7))
plt.plot(when[60:-4], to_come[60:-4], color="C0", lw=1)
print(f"{'':22s}{'R2':>7s}{'right side':>12s}")
for (name, gap), colour in zip(gaps.items(), ["C2", "C1"]):
    t, said, usual = trial(gap)
    miss, plain = to_come[t] - said, to_come[t] - usual
    r2 = 1 - np.sum(miss**2)/np.sum(plain**2)
    right = np.mean((said > usual) == (to_come[t] > usual))
    print(f"{name:22s}{r2:7.2f}{right:12.0%}")
    plt.plot(when[t], said, color=colour, label=name)
plt.ylabel("growth over the next four quarters, %")
plt.legend()
```

The loop never looked ahead. The column did. It is the line with `center=True`: an average of nine quarters around today already holds the four quarters you are asked to predict. If output is about to rise, the trend is already higher than today, and the gap is negative.

Look for this in every column that you did not build yourself. A cycle, a smoothed index, a seasonally adjusted series: each may have been computed from the whole record.

```python check
t, said, usual = trial(gaps["trend centred on today"])
r2 = 1 - np.sum((to_come[t] - said)**2)/np.sum((to_come[t] - usual)**2)
assert round(r2, 2) == 0.37
t, said, usual = trial(gaps["trend of the last nine"])
r2 = 1 - np.sum((to_come[t] - said)**2)/np.sum((to_come[t] - usual)**2)
assert abs(r2) < 0.005, r2
```

=== codechallenge | forecast-evaluation-challenge | Overwrite the future
skills: forecast.rolling-evaluation
minutes: 14
level: advanced

Four routines forecast next quarter's inflation. Each takes the whole series and the number of the quarter to be forecast, `t`. Each promises to use only `y[:t]`. Some lie.

You cannot read every line of other people's code, but you can test it. Write `peeks(routine, y, t)`. Forecast once. Then replace everything from quarter `t` on by nonsense and forecast again. Return `True` if the forecast moved.

```python starter
import numpy as np
import statsmodels.api as sm

y = sm.datasets.macrodata.load_pandas().data["infl"].to_numpy()[1:]

def last_four(y, t):
    return y[t-4:t].mean()

# one lag, in units of the usual size
def scaled(y, t):
    z = (y - y.mean())/y.std()
    b = z[1:t] @ z[:t-1]/(z[:t-1] @ z[:t-1])
    return y.mean() + y.std()*b*z[t-1]

# the average of three quarters
def smoothed(y, t):
    soft = np.convolve(y, np.ones(3)/3, "same")
    return soft[t-1]

# the best of four window lengths
def tuned(y, t):
    total, s = np.r_[0, np.cumsum(y)], np.arange(12, t)
    def cost(k):
        return np.mean((y[s] - (total[s] - total[s-k])/k)**2)
    best = min([1, 2, 4, 8], key=cost)
    return y[t-best:t].mean()

def peeks(routine, y, t):
    before = ...
    # a copy of y whose quarters from t on are replaced
    nonsense = ...
    after = ...
    return ...

routines = [last_four, scaled, smoothed, tuned]
verdict = {f.__name__: peeks(f, y, 100) for f in routines}
```

```python tests
mine = y.copy()
honest = lambda y, t: 0.5*y[t-1] + 1
late = lambda y, t: 0.5*y[t-1] + 0.001*y[t+30]
found = peeks(honest, y, 100), peeks(late, y, 100)
assert not found[0], "this one uses the past only"
assert found[1], "a leak from thirty quarters ahead is a leak too"
assert np.array_equal(mine, y), "work on a copy: y itself was changed"
told = {k: bool(v) for k, v in verdict.items()}
right = dict(last_four=False, scaled=True, smoothed=True, tuned=False)
assert told == right, f"check your verdicts: {told}"
for f in routines:
    miss = np.array([y[t] - f(y, t) for t in range(43, len(y) - 1)])
    word = "peeks" if told[f.__name__] else "honest"
    rmse = np.sqrt(np.mean(miss**2))
    print(f"{f.__name__:10s} {word:7s} RMSE {rmse:.2f}")
```

```python solution
import numpy as np
import statsmodels.api as sm

y = sm.datasets.macrodata.load_pandas().data["infl"].to_numpy()[1:]

def last_four(y, t):
    return y[t-4:t].mean()

def scaled(y, t):
    z = (y - y.mean())/y.std()
    b = z[1:t] @ z[:t-1]/(z[:t-1] @ z[:t-1])
    return y.mean() + y.std()*b*z[t-1]

def smoothed(y, t):
    soft = np.convolve(y, np.ones(3)/3, "same")
    return soft[t-1]

def tuned(y, t):
    total, s = np.r_[0, np.cumsum(y)], np.arange(12, t)
    def cost(k):
        return np.mean((y[s] - (total[s] - total[s-k])/k)**2)
    best = min([1, 2, 4, 8], key=cost)
    return y[t-best:t].mean()

def peeks(routine, y, t):
    before = routine(y, t)
    nonsense = y.copy()
    nonsense[t:] = 1000 + 7*np.arange(len(y) - t)
    after = routine(nonsense, t)
    return not np.isclose(before, after, rtol=1e-12, atol=1e-12)

routines = [last_four, scaled, smoothed, tuned]
verdict = {f.__name__: peeks(f, y, 100) for f in routines}
```

hint: Forecast, copy the series, overwrite the copy from `t` on, forecast again.
hint: `nonsense = y.copy()` and then `nonsense[t:] = 1000`. Without the copy you destroy the data.
hint: Compare with `np.isclose(before, after)` and return the opposite.
success: You found two leaks without reading a line of the routines. The one with the smallest error is the worst liar. The other gained next to nothing from its leak, which does not make it honest.

=== case | forecast-evaluation-case | Umbrellas in March
skills: forecast.rolling-evaluation, forecast.forecast-diagnostics
minutes: 8
level: advanced

A chain of kiosks forecasts how many umbrellas it will sell tomorrow. A regression uses the weekday, last week's sales and the rain of the day. It was tried on two years with a rolling origin, then put to work in March. Errors are in umbrellas a day.

| | Two years of trials | In use, since March |
|---|---|---|
| Regression with rain, RMSE | 31 | 58 |
| Same weekday last week, RMSE | 64 | 66 |

step: Where do you look first?
- [ ] At the sample: two years are too short. :: Too short a sample shows in the trials as well, because each trial fits on less.
- [x] At the rain: the trials used what fell, not what was forecast. :: The column was not known on the evening before. The trials were given tomorrow's weather.
- [ ] At the loop: a rolling origin is not strict enough. :: The loop is right. It was handed a column that knew the future.
- [ ] At March, which must have been unusual. :: Then the simple rule would have suffered as well. It went from 64 to 66.
explain: Ask of every column when it was known. The rain of a day is known on the evening of that day.

step: How do you repair the trials?
- [x] Use the rain forecasts as they were issued on each evening. :: Then the trial holds what the kiosk will hold.
- [ ] Drop the rain, since it cannot be known. :: A forecast of the rain can be known, and it carries most of what matters.
- [ ] Add noise to the rain until the error is 58. :: That fits the trial to the answer. Real forecasts are wrong in their own way, more so in a storm.
explain: A trial has to use the column in the state it had at the origin, mistakes included.

step: The new trials give 56 for the regression, close to the 58 in use. After a rainy day its forecasts are 12 umbrellas too low on average. What does that say?
- [ ] There is still a leak somewhere in the trials. :: A leak makes errors too small. It does not make them predictable.
- [ ] Nothing, since trials and use now agree. :: The average size of an error hides a pattern in its sign.
- [x] Something known is not used yet. :: Rain today changes the sales of tomorrow. Errors that can be predicted from yesterday mean that yesterday has more to say.
explain: Ask two things of any list of errors: whether they are too small to be true, and whether something known beforehand explains them.

=== match | forecast-evaluation-match | How did the future get in?
skills: forecast.rolling-evaluation
minutes: 7
level: advanced

Each of these steps is common, and none of them looks like cheating. Match the step with the way it lets the future in.

A trend drawn through the whole record => Its value for 1990 bends with what came in 1992
Shuffled folds on daily data => Yesterday and tomorrow sit in training while today is tested
Shares picked from today's index => The firms that failed on the way are missing
Growth over four quarters, fitted up to last quarter => The last outcomes overlap with quarters still to come
The best of forty settings, judged on the test years => The test years have become training years
Output as printed in today's file => Revisions published years later are inside

=== quiz | forecast-evaluation-checkpoint | Too good for an exchange rate
skills: forecast.forecast-diagnostics, forecast.rolling-evaluation
minutes: 4
level: advanced
variant: forecast-evaluation-checkpoint-v1

A colleague forecasts tomorrow's change of an exchange rate. Over eight years of trials the R² is 0.31. For this pair no trial you trust has ever passed 0.01. What do you do first?

- [ ] Test whether 0.31 is significantly above zero. :: With 2,000 days it surely is. Significance does not say where the information came from.
- [ ] Subtract the cost of trading and look again. :: Costs make a wrong number smaller. They do not make it right.
- [ ] Repeat the trials on the last two years only. :: A leak works in every period.
- [x] Overwrite the days after an origin with nonsense. :: If that forecast moves, it had seen them. It takes a minute and settles the matter.

hint: A forecast can beat the noise only if it knows the shock.
explain: The expected squared error of an honest forecast cannot fall below the noise. When the result is too good, look for the covariance with the future before you look for a reason to believe it.
