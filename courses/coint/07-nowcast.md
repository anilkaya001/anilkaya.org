---
course: coint
module: nowcast
title: 7 · Nowcasting on a ragged edge
summary: The quarter is over, its figure is not out, and half of it is already known.
---

=== read | coint-nowcast-edge | The quarter is over. What was it?
skills: coint.nowcasting, coint.dynamic-factor
minutes: 9
level: advanced

It is the second week of January 2009. The last quarter of 2008 is over, and nobody can say how much American output grew in it. The first estimate comes at the end of the month.

But look at what is on the table. The bill rate of the quarter was known on its last day. The unemployment rate came out a week later. Put them into a regression, one after the other, and see how much of growth they already explain.

| What you know | Known | Share of growth explained | Typical miss since 1985 |
|---|---|---|---|
| only the average of the past | | 0 % | 0.62 |
| output and consumption, one quarter earlier | during the quarter | 21 % | 0.52 |
| and the bill rate | on its last day | 26 % | 0.50 |
| and the unemployment rate | a week later | 50 % | 0.47 |
| and output itself | four weeks later | 100 % | 0 |

A forecast of the present is called a **nowcast**. Central banks keep one running all year, because their decisions cannot wait for the figure.

## A table with a torn edge

The trouble is the shape of the data. Rates are known at once, surveys within days, production within weeks, output after a month. On any day some columns reach into December and others stop in September. An ordinary regression wants full rows.

A state-space model does not. In the [Kalman filter](/lab/cointegration-vecm-state-space/#coint-state-space-guide) a figure that is missing takes its row out of $Z$, and nothing else changes. Giannone, Reichlin and Small turned this into a method for large sets of series in 2008 [@giannone2008]. Their question was not only "what is output?" but "what is each release worth?".

::: statement What a release is worth
Let $y$ be the figure you want, $\Omega$ all that is published today, and $\Omega'$ all that will be published after the next release. Write $n = \E[y \mid \Omega]$ for today's nowcast and $n' = \E[y \mid \Omega']$ for the next one. Then

$$ {#eq:lean}
\E[\,n' \mid \Omega\,] = n,
$$

$$ {#eq:worth}
\Var(y \mid \Omega) = \E\big[\Var(y \mid \Omega') \mid \Omega\big] + \Var(n' \mid \Omega).
$$

If all figures are jointly normal, $\Var(y \mid \Omega')$ does not depend on what the release will say.
:::

::: proof A guess about your next guess
All that is known today is still known after the release. So averaging the better forecast over what the release may say gives today's forecast. That is [eq:lean].

Now write the miss as $y - n = (y - n') + (n' - n)$. Fix what is known after the release. Then the second bracket is a number, and the first has mean zero. So their product has mean zero, and the squares add up. Average the squares given $\Omega$: the left side is $\Var(y \mid \Omega)$, and the right side is [eq:worth].

For a joint normal law, the variance that is left after a regression is one number for all values of the regressors.
:::

Both lines are worth a minute.

The first says that a good nowcast never leans. If you can guess in which direction you will revise it on Friday, revise it today.

The second says that the variance a release removes is the mean square of the revision it is expected to cause. **A release that never moves you is worth nothing, however famous it is.** And you can know its worth in advance. You cannot know on Monday what Friday's figure will be. You can know how much it will teach you.

::: example The worth of the unemployment rate
In the table, the unemployment rate lifts the share explained from 26 % to 50 %. Growth has a standard deviation of 0.87 points. So a quarter of its variance, $0.24 \times 0.87^2$, goes with one release. The root of that is 0.43 points: the size of revision to expect on the Friday of the jobs report.
:::

::: pitfall Half explained is not half known
The third column was computed from the whole record, and it flatters. Go through the years from 1985 with coefficients estimated on the past alone, and the typical miss falls from 0.50 to 0.47. After 1985 the economy had grown calm, and little was left to explain. Even that gain belongs to one recession. Stop at the end of 2007, and the miss is 0.46 without the unemployment rate and 0.47 with it.

One series more, consumer prices, raises the share explained again, and it makes the miss *larger*. A longer list of releases is not a better nowcast.
:::

::: practice Keep a calendar and a diary
- For each series, note the day of publication. A backtest may use a figure from that day on, and not earlier.
- Write down the nowcast after every release. The revisions should have mean zero, and one should not foretell the next.
- Print it beside two naive rivals: the average, and last quarter's figure. How to judge the difference is shown in [the course on forecasting](/lab/univariate-time-series-forecasting/#forecast-comparison-idea).
:::

```python check
import numpy as np
import statsmodels.api as sm
d = sm.datasets.macrodata.load_pandas().data
when = (d["year"] + (d["quarter"] - 1)/4).to_numpy()[2:]
grow = lambda k: 100*np.diff(np.log(d[k].to_numpy()))
move = lambda k: np.diff(d[k].to_numpy())
g, c = grow("realgdp"), grow("realcons")
y, one = g[1:], np.ones(len(g) - 1)
parts = [[one], [g[:-1], c[:-1]], [move("tbilrate")[1:]],
         [move("unemp")[1:]], [grow("cpi")[1:]]]
share, miss, calm, cols = [], [], [], []
for more in parts:
    cols += more
    X = np.column_stack(cols)
    fit = lambda t: np.linalg.lstsq(X[:t], y[:t], rcond=None)[0]
    share.append(1 - np.var(y - X @ fit(len(y)))/np.var(y))
    e = [y[t] - X[t] @ fit(t) for t in np.where(when >= 1985)[0]]
    miss.append(np.sqrt(np.mean(np.square(e))))
    calm.append(np.sqrt(np.mean(np.square(e[:92]))))
assert np.allclose(share, (0, 0.21, 0.26, 0.50, 0.51), atol=0.006), share
assert [round(v, 2) for v in miss[:4]] == [0.62, 0.52, 0.50, 0.47], miss
assert miss[4] > miss[3] + 0.02
assert when[np.where(when >= 1985)[0][91]] == 2007.75
assert [round(v, 2) for v in calm[2:4]] == [0.46, 0.47], calm
assert round(np.std(y), 2) == 0.87
assert round(np.sqrt(share[3] - share[2])*np.std(y), 2) == 0.43
```

=== interactive | coint-nowcast-dial | Early and poor, or late and exact?
skills: coint.nowcasting
minutes: 6
level: advanced
param: surveys | Surveys, published at once | 0 to 20 by 1 | 10
param: hazy | Noise of one survey | 0.5 to 4 by 0.25 | 2
param: late | Days until the exact figure is out | 0 to 90 by 10 | 40

Growth is hidden and has a memory. Each month a few poor surveys come out on its last day. One nearly exact figure for the same month comes later. The stairs show how much of the doubt about the quarter is left on each day.

Guess first: in the middle of the quarter, who knows more, ten poor surveys or the exact figure that is forty days late?

```python
import numpy as np
import matplotlib.pyplot as plt

surveys, hazy, late = int({{surveys}}), {{hazy}}, {{late}}

# Monthly growth has memory 0.8. The quarter's growth weighs five
# months: 1/3, 2/3, 1, 2/3, 1/3. Months 0, 1, 2 are the quarter.
month = np.arange(-24, 3)
V = 0.8**abs(month[:, None] - month)
weight = np.zeros(27)
weight[-5:] = np.array([1, 2, 3, 2, 1])/3
closes = 30*(month + 1)

def doubt(day, early=True, exact=True):
    # every published figure adds its precision to its month
    known = np.zeros(27)
    if early:
        known += surveys/hazy**2*(closes <= day)
    if exact:
        known += (1/0.3**2)*(closes + late <= day)
    left = np.linalg.inv(np.linalg.inv(V) + np.diag(known))
    return 100*(weight @ left @ weight)/(weight @ V @ weight)

days = np.arange(-30, 151)
plt.figure(figsize=(6, 3.7))
lines = {"both": (True, True, "C1", 2),
         "surveys": (True, False, "C2", 1.2),
         "exact figure": (False, True, "C0", 1.2)}
for name, (early, exact, colour, width) in lines.items():
    stairs = [doubt(d, early, exact) for d in days]
    plt.step(days, stairs, where="post", color=colour, lw=width,
             label=name)
plt.axvspan(0, 90, color="C3", alpha=0.15, lw=0)
plt.ylim(0, 100)
plt.xlabel("day; the shaded band is the quarter")
plt.ylabel("doubt left, % of the variance")
plt.legend()
print("doubt left, %   surveys  exact  both")
for day in (45, 90):
    print(f"day {day:<11d} {doubt(day, True, False):7.0f} "
          f"{doubt(day, False, True):6.0f} {doubt(day):5.0f}")
```

Being early buys more than being good, until the good figure arrives. Set its delay to zero and the surveys are worth almost nothing. This is why nowcasts listen to surveys of purchasing managers. The questions are simple, and the answers are out at once.

And look at day 0. Before the quarter has begun, nearly two thirds of the doubt about it is already gone. The next lesson says why.

=== read | coint-nowcast-factor | One thing that moves them all
skills: coint.dynamic-factor
minutes: 11
level: advanced

Take six quarterly series of the American economy: the bill rate, unemployment, consumption, income, investment, output. They make fifteen pairs, and each pair has a correlation of its own. Can fewer than fifteen numbers tell the story?

Six will nearly do. Give each series one number, its tie to something common. Multiply the numbers of any two series, and you come close to their correlation.

| Series | Its tie to the common factor | With output: product | With output: measured |
|---|---|---|---|
| output | 0.92 | | |
| unemployment, change | −0.83 | −0.76 | −0.69 |
| investment | 0.79 | 0.73 | 0.82 |
| consumption | 0.73 | 0.67 | 0.66 |
| income | 0.58 | 0.53 | 0.43 |
| bill rate, change | 0.50 | 0.46 | 0.29 |

Over all fifteen pairs the products miss by 0.10 on average. It is as if one hidden thing moved all six, and each added noise of its own. Economists call the hidden thing the business cycle, or activity, or $f$. That is a **dynamic factor model**. Books call the ties loadings, and they are not the loadings of module 4.

::: statement One factor behind many series
Measure each series from its mean, in its own standard deviations. Let $x_{jt} = \lambda_j f_t + e_{jt}$, where the $e_{jt}$ are independent normal errors with variances $R_j$, and $f_t = \phi f_{t-1} + u_t$. Suppose that $f_t \sim \N(a, P)$ is believed before the quarter, and that the series in the set $J$ have been published. Then $f_t \sim \N(a^+, P^+)$ with

$$ {#eq:pool}
\frac{1}{P^+} = \frac{1}{P} + \sum_{j\in J}\frac{\lambda_j^2}{R_j}, \qquad
a^+ = P^+\Big(\frac{a}{P} + \sum_{j\in J}\frac{\lambda_j\,x_{jt}}{R_j}\Big).
$$
:::

::: proof Precisions add
Given $f$, the published figures are independent. So their joint chance, times the bell curve of the belief, has the exponent

$$
-\tfrac{1}{2}\Big[\frac{(f-a)^2}{P} + \sum_{j\in J}\frac{(x_{jt}-\lambda_j f)^2}{R_j}\Big].
$$

It is a quadratic in $f$, so the law is normal again. The coefficient of $f^2$ in the bracket is the new precision, and the coefficient of $-2f$ is the precision times the new centre. Read them off.
:::

Look at the sum over $J$. It runs over what has been published, and a series that is late is left out of it. That is all there is to a ragged edge.

Look at the weights as well. A series counts by $\lambda_j/R_j$: how closely it follows the common thing, over how much noise it brings. Every series adds precision, however poor it is. A hundred series with a tie of only 0.3 each cut its standard deviation from 1 to 0.3, though none of them shows $f$ by itself.

Where do the $\lambda_j$ come from? The quick way is a principal component, the weighted average of the series that captures most of their variance. With only six series it takes some of their own noise along: twelve of the fifteen products are larger than what was measured. With many series this fades. Let both the number of series and the length of the record grow. Then forecasts made with such averages become as good as if the factors were known [@stock2002]. The thorough way is maximum likelihood, by the [EM algorithm](/lab/maximum-likelihood-numerical-econometrics/#mle-latent-climb). Bańbura and Modugno worked it out for data with any pattern of holes [@banbura2014]. Nor must the noise terms be truly independent of each other: with many series the method forgives a good deal [@doz2012].

## A quarter is made of months

Output is quarterly, most other series are monthly. In a model of months, a quarterly figure is one more reading. It arrives every third month and shows several months at once. Which ones?

::: statement The growth of a quarter
Let output of a quarter be the average of its three monthly levels. (With logarithms this holds nearly.) Let $m$ be its last month, and let $g_t = y_t - y_{t-1}$ be monthly growth. Then the growth from one quarter to the next is

$$ {#eq:tent}
\tfrac{1}{3}\big(g_m + 2g_{m-1} + 3g_{m-2} + 2g_{m-3} + g_{m-4}\big).
$$
:::

::: proof Count the months
The change of the average is the average of three changes over three months, $y_{m-i} - y_{m-3-i}$ for $i = 0, 1, 2$. Each is a sum of three monthly growth rates: $g_{m-i} + g_{m-i-1} + g_{m-i-2}$. Write the three sums under each other and count how often each month occurs: 1, 2, 3, 2, 1.
:::

So a third of the weight lies on two months of the quarter *before*. When the quarter begins, those months are over. This is why the doubt on day 0 was not complete. And the last month of the quarter carries only a ninth of the weight: a fine December cannot save a bad October.

Mariano and Murasawa put these five weights into a Kalman filter in 2003. They could then read off monthly growth of output, which the United States does not publish [@mariano2003]. The first index of this family, by Stock and Watson, dates from 1989 [@stock1989]. The New York Fed has described its own system, which runs on the same principles with many more series [@bok2018].

There is a road without a hidden state. A **MIDAS** regression puts the monthly figures straight on the right-hand side and lets a smooth curve of two or three numbers set their weights. Clements and Galvão found that monthly data on the current quarter improve forecasts of American output, and that this is an effective way to use them [@clements2008].

::: pitfall A factor is an average, and averages have members
Put twelve price series and two production series into the machine. The first factor will be inflation, whatever you call it in the paper. Look at the $\lambda_j$ before you name $f$, and ask whether one series is there twice under two names.
:::

::: practice Building one
- Choose series by what they measure and when they come out, not by the hundred.
- Print the table of ties, with the share of each series that is its own noise.
- Re-estimate on the data that were available at the time when you judge it.
:::

```python check
import numpy as np
import statsmodels.api as sm
d = sm.datasets.macrodata.load_pandas().data
grow = lambda k: 100*np.diff(np.log(d[k].to_numpy()))
move = lambda k: np.diff(d[k].to_numpy())
X = np.column_stack([move("tbilrate"), move("unemp"), grow("realcons"),
                     grow("realdpi"), grow("realinv"), grow("realgdp")])
C = np.corrcoef(X.T)
Z = (X - X.mean(0))/X.std(0)
w, V = np.linalg.eigh(C)
f = Z @ V[:, -1]*np.sign(V[-1, -1])
lam = Z.T @ f/len(f)/f.std()
assert lam.round(2).tolist() == [0.50, -0.83, 0.73, 0.58, 0.79, 0.92]
made = np.outer(lam, lam)
assert made[5, :5].round(2).tolist() == [0.46, -0.76, 0.67, 0.53, 0.73]
assert C[5, :5].round(2).tolist() == [0.29, -0.69, 0.66, 0.43, 0.82]
pairs = np.triu_indices(6, 1)
assert len(pairs[0]) == 15
assert round(1/np.sqrt(1 + 100*0.3**2/(1 - 0.3**2)), 1) == 0.3
assert round(abs(C - made)[pairs].mean(), 2) == 0.10
assert (abs(made) > abs(C))[pairs].sum() == 12
rng = np.random.default_rng(1)
y = rng.normal(size=9).cumsum()
g = np.diff(y)
q = y[6:9].mean() - y[3:6].mean()
assert np.isclose(q, (g[7] + 2*g[6] + 3*g[5] + 2*g[4] + g[3])/3)
```

=== code | coint-nowcast-year | A country that reports once a year
skills: coint.dynamic-factor, coint.nowcasting
minutes: 13
level: advanced

Suppose the United States published output once a year: growth from one fourth quarter to the next, and nothing more. For 2008 the statement would be −1.9 %, spread over the year as you like. The unemployment rate still comes out every quarter.

Can the two together say *when* in the year output fell? The model has hidden quarterly growth with a memory. It never sees a quarterly figure for output, not even to choose its numbers. You can, afterwards. Which quarter of 2008 do you expect it to miss most?

```python
import numpy as np
import matplotlib.pyplot as plt
import statsmodels.api as sm

d = sm.datasets.macrodata.load_pandas().data
quarter = d["quarter"].to_numpy(int)[1:]
when = d["year"].to_numpy()[1:] + (quarter - 1)/4
truth = 100*np.diff(np.log(d["realgdp"].to_numpy()))
jobs = np.diff(d["unemp"].to_numpy())
n = len(truth)

# What is published: unemployment every quarter, output in the
# fourth quarter only, as the sum of the year's four growth rates.
annual = np.full(n, np.nan)
for t in np.where(quarter == 4)[0]:
    if t >= 3:
        annual[t] = truth[t - 3:t + 1].sum()

# The likeliest numbers, found from these two columns alone:
# mean and memory of growth, size of its surprises, and
# change in unemployment = 0.02 - 0.36 (growth - mean) + noise 0.20
mean, memory, shock, tie, noise = 0.76, 0.74, 0.52, -0.36, 0.20

# The hidden state holds the growth of the last four quarters.
T = np.diag([1.0, 1, 1], -1)
T[0, 0] = memory
Q = np.zeros((4, 4))
Q[0, 0] = shock**2
s, P = np.zeros(4), np.eye(4)*shock**2/(1 - memory**2)
before, after = [], []
for t in range(n):
    before.append((s, P))
    readings = [(np.array([tie, 0, 0, 0]), jobs[t] - 0.02, noise**2)]
    if not np.isnan(annual[t]):
        # the yearly figure shows all four quarters at once
        readings.append((np.ones(4), annual[t] - 4*mean, 0.0))
    for z, seen, var in readings:
        K = P @ z/(z @ P @ z + var)
        s, P = s + K*(seen - z @ s), P - np.outer(K, z @ P)
    after.append((s, P))
    s, P = T @ s, T @ P @ T.T + Q

# hindsight, backwards
found = [after[-1][0]]
for t in range(n - 2, -1, -1):
    C = after[t][1] @ T.T @ np.linalg.pinv(before[t + 1][1])
    found.append(after[t][0] + C @ (found[-1] - before[t + 1][0]))
found = mean + np.array(found[::-1])[:, 0]
even = np.repeat(annual[quarter == 4][1:]/4, 4)

known = (when >= 1960) & (when < 2009)
miss = lambda e: np.sqrt(np.mean(e[known]**2))
print("typical miss, points")
print(f"  the year in equal parts  "
      f"{miss(truth - np.r_[np.zeros(3), even, np.zeros(3)]):.2f}")
print(f"  with unemployment        {miss(truth - found):.2f}")
of2008 = (when >= 2008) & (when < 2009)
print("the four quarters of 2008, %")
for name, v in (("found", found), ("truth", truth)):
    print(f"  {name}" + "".join(f"{x:6.1f}" for x in v[of2008]))

late = (when >= 2004) & (when < 2009)
plt.figure(figsize=(6, 3.7))
plt.step(when[late], (np.r_[np.zeros(3), even, np.zeros(3)])[late],
         where="mid", color="C3", label="the year in equal parts")
plt.plot(when[late], found[late], color="C1", label="found")
plt.plot(when[late], truth[late], "o", color="C0", ms=4, label="truth")
plt.xticks(range(2004, 2010))
plt.ylabel("growth of output in a quarter, %")
plt.legend()
```

One number for the year and a jobless rate were enough to place the fall at its end. Over all years the help is smaller, a typical miss of 0.57 where equal parts give 0.65. The first two quarters come out in the wrong order, because the bounce in the spring of 2008 never reached the labour market. What no series carries, no filter can find.

The yearly figure entered as one more reading, with a row of ones. A monthly model of quarterly output uses the row 1, 2, 3, 2, 1 in the same place.

```python check
assert found[of2008].round(1).tolist() == [0.4, -0.2, -0.7, -1.3]
assert truth[of2008].round(1).tolist() == [-0.2, 0.4, -0.7, -1.4]
assert round(annual[of2008][-1], 1) == -1.9
assert round(miss(truth - found), 2) == 0.57
assert round(miss(truth - np.r_[np.zeros(3), even, np.zeros(3)]), 2) == 0.65
```

=== read | coint-nowcast-news | The worst number of the quarter moved nothing
skills: coint.news, coint.dynamic-factor
minutes: 10
level: advanced

In the last quarter of 2008 private investment in the United States fell by 6.7 %. No other figure of that quarter looked as bad. Feed it to a nowcast of output, and the nowcast moves by 0.01 points, upwards.

A small number had done the damage before: the unemployment rate rose by 0.9 points, and the nowcast lost a full point. Here is the whole diary, from a model with one factor that knew the data up to the third quarter. Growth is the change of the logarithm times 100, so a fall of 6.7 % reads −6.92.

| Release | Expected | Came | Surprise | Weight | Moves it by | Nowcast |
|---|---|---|---|---|---|---|
| none yet | | | | | | 0.12 |
| bill rate, change | −0.40 | −1.05 | −0.65 | 0.39 | −0.25 | −0.13 |
| unemployment, change | 0.32 | 0.90 | 0.58 | −1.67 | −0.98 | −1.11 |
| consumption, growth | −0.35 | −0.78 | −0.44 | 0.36 | −0.16 | −1.27 |
| income, growth | −0.60 | 0.83 | 1.43 | 0.16 | 0.23 | −1.04 |
| investment, growth | −7.21 | −6.92 | 0.29 | 0.05 | 0.01 | −1.02 |
| output, growth | | −1.38 | | | | |

By the time investment was asked, the model expected −7.2. It got −6.9. A terrible number, and no news.

The order of the last three is made up for this lesson. In America they are printed with output, on the same morning. One at a time, they show who would get the credit.

**A release counts by its surprise, not by its size.** Traders know this well. When a bad figure comes out better than feared, prices often rise.

::: statement How a revision splits
Let $y$ be the figure you want, and let the releases $x_1, \dots, x_k$ come out together. Given what was known before, all are jointly normal. Let $S$ be the variance matrix of the releases, with an inverse, and $c$ the vector of their covariances with $y$. Then the nowcast moves by

$$ {#eq:news}
n' - n = \sum_{j=1}^{k} w_j\,\big(x_j - \E[x_j \mid \Omega]\big), \qquad w = S^{-1}c .
$$

The weights are known before the releases are. The doubt that is left is $\Var(y \mid \Omega) - c'S^{-1}c$.
:::

::: proof A regression on surprises
Write $s$ for the vector of surprises and choose $w$ so that the rest, $y - n - w's$, has no covariance with any of them. That asks for $c - Sw = 0$, so $w = S^{-1}c$. Under a normal law, no covariance means independence. So once the surprises are known, the best guess of the rest is still its mean, which is zero. The best guess of $y$ is $n + w's$.

The rest has the variance $\Var(y \mid \Omega) - 2w'c + w'Sw$, and $Sw = c$ turns this into the last line of the statement.
:::

Bańbura and Modugno built this split into their method, for releases that come out together as well [@banbura2014]. A committee does not want a number that jumps. It wants to hear: "The nowcast fell by 0.25 because the bill rate did, and by 0.98 because of jobs."

::: example The same figure at three moments
How much did investment matter? It depends on when you ask.

| Investment is known | Expected | Weight | Its part of the revision |
|---|---|---|---|
| before all others | −2.07 | 0.12 | −0.60 |
| together with the other four | −2.07 | 0.05 | −0.25 |
| after all others | −7.21 | 0.05 | 0.01 |

The total revision is −1.14 in every case. Only the split changes, because the releases share their news. Whoever comes first gets the credit. So a split needs its order printed beside it.
:::

This also settles an old puzzle about surveys. They are poor measures of output, and yet nowcasts listen to them. They come first. For the euro area, Bańbura and Rünstler find that surveys hold news about output beyond the figures for activity. It shows only when their earlier publication is taken into account [@banbura2011].

::: pitfall The file of today is not the file of that day
Every number above was taken from a file closed in 2009. The people of that winter had first estimates, which were revised for years afterwards. A backtest on final figures shows a nowcast that nobody could have made.

Croushore and Stark collected the snapshots, one for each quarter, so that such tests can be honest [@croushore2001]. They call each snapshot a **vintage**. Use the vintage of the day, or say that you did not.
:::

## Where the frontier is

The machinery has been in place since about 2014. What has moved since then is trust in its numbers. The spring of 2020 brought figures far outside anything on record, and a model that takes them as ordinary data believes afterwards that everything is possible. Lenza and Primiceri found that for estimating the coefficients of a vector autoregression one may leave such observations out. For the width of a forecast one may not, because it would come out too narrow [@lenza2022].

Two questions are open. One is how much daily sources, such as card payments and texts, add once the calendar has been respected. The other is how to track ties that drift without chasing noise.

::: practice What goes on the page
- Before each release: what the model expects of it, and how far one unit of surprise will move the nowcast.
- After it: surprise times weight, in that order, for every release of the day.
- In every backtest: the vintage used, the day of publication of each series, and the naive rivals.
:::

```python check
import numpy as np
import statsmodels.api as sm
d = sm.datasets.macrodata.load_pandas().data
when = (d["year"] + (d["quarter"] - 1)/4).to_numpy()[1:]
grow = lambda k: 100*np.diff(np.log(d[k].to_numpy()))
move = lambda k: np.diff(d[k].to_numpy())
X = np.column_stack([move("tbilrate"), move("unemp"), grow("realcons"),
                     grow("realdpi"), grow("realinv"), grow("realgdp")])
t = int(np.argmin(abs(when - 2008.75)))
mu, sd = X[:t].mean(0), X[:t].std(0)
Z = (X - mu)/sd
w, V = np.linalg.eigh(Z[:t].T @ Z[:t]/t)
f = Z[:t] @ V[:, -1]*np.sign(V[-1, -1])
f = f/f.std()
lam = Z[:t].T @ f/t
R, phi = 1 - lam**2, f[1:] @ f[:-1]/(f[:-1] @ f[:-1])
m, P = 0.0, 1.0
for z in Z[:t]:
    m, P = phi*m, phi*phi*P + 1 - phi*phi
    new = 1/(1/P + (lam**2/R).sum())
    m, P = new*(m/P + (lam*z/R).sum()), new
m, P = phi*m, phi*phi*P + 1 - phi*phi
now = lambda m: mu[5] + sd[5]*lam[5]*m
def diary(order, m, P):
    rows = []
    for j in order:
        due = mu[j] + sd[j]*lam[j]*m
        new = 1/(1/P + lam[j]**2/R[j])
        m2 = new*(m/P + lam[j]*Z[t, j]/R[j])
        gap = X[t, j] - due
        rows.append((due, X[t, j], gap, (now(m2) - now(m))/gap,
                     now(m2) - now(m), now(m2)))
        m, P = m2, new
    return np.array(rows)
assert round(now(m), 2) == 0.12
told = [(-0.40, -1.05, -0.65, 0.39, -0.25, -0.13),
        (0.32, 0.90, 0.58, -1.67, -0.98, -1.11),
        (-0.35, -0.78, -0.44, 0.36, -0.16, -1.27),
        (-0.60, 0.83, 1.43, 0.16, 0.23, -1.04),
        (-7.21, -6.92, 0.29, 0.05, 0.01, -1.02)]
assert np.allclose(diary(range(5), m, P), told, atol=0.0061)
first = diary([4], m, P)[0]
assert np.allclose(first[[0, 3, 4]], (-2.07, 0.12, -0.60), atol=0.006)
a = sd[:5]*lam[:5]
S = np.outer(a, a)*P + np.diag(sd[:5]**2*R[:5])
weights = np.linalg.solve(S, sd[5]*lam[5]*P*a)
gaps = X[t, :5] - mu[:5] - a*m
assert np.allclose((weights[4], weights[4]*gaps[4]), (0.05, -0.25), atol=0.006)
assert round(weights @ gaps, 2) == -1.14
# the challenge that follows takes its numbers from the same model
full, o = sd*lam, [5, 0, 1]
C = np.outer(full, full)*P + np.diag(sd**2*R)
assert C[np.ix_(o, o)].round(3).tolist() == [
    [0.617, 0.284, -0.166], [0.284, 0.730, -0.095], [-0.166, -0.095, 0.090]]
assert (mu + full*m)[:2].round(2).tolist() == [-0.40, 0.23]
assert round(X[t, 5], 2) == -1.38 and round(100*np.exp(X[t, 4]/100) - 100, 1) == -6.7
```

=== code | coint-nowcast-winter | A winter, one release at a time
skills: coint.news, coint.dynamic-factor
minutes: 12
level: advanced

The machine behind the diary, in full. Ties to one factor come from a principal component on the data up to the quarter before. The filter adds one release at a time and prints what it had expected.

It starts with the first quarter of 2009. Unemployment jumped by 1.2 points and the bill rate hardly moved. Before you run it, say which of the two will move the nowcast up.

```python
import numpy as np
import statsmodels.api as sm

d = sm.datasets.macrodata.load_pandas().data
when = (d["year"] + (d["quarter"] - 1)/4).to_numpy()[1:]
grow = lambda k: 100*np.diff(np.log(d[k].to_numpy()))
move = lambda k: np.diff(d[k].to_numpy())
series = {"bill rate": move("tbilrate"), "unemployment": move("unemp"),
          "consumption": grow("realcons"), "income": grow("realdpi"),
          "investment": grow("realinv"), "output": grow("realgdp")}
X = np.column_stack(list(series.values()))

# then try 2008.5, 2009.25, 1980.25
quarter = 2009.0
t = int(np.argmin(abs(when - quarter)))

# the past alone decides units, ties, noise and memory
mean, sd = X[:t].mean(0), X[:t].std(0)
Z = (X - mean)/sd
vectors = np.linalg.eigh(Z[:t].T @ Z[:t])[1]
f = Z[:t] @ vectors[:, -1]*np.sign(vectors[-1, -1])
f = f/f.std()
tie = Z[:t].T @ f/t
noise = 1 - tie**2
memory = f[1:] @ f[:-1]/(f[:-1] @ f[:-1])

def learn(a, P, j, z):
    # one published figure: precisions add
    new = 1/(1/P + tie[j]**2/noise[j])
    return new*(a/P + tie[j]*z/noise[j]), new

def overnight(a, P):
    return memory*a, memory**2*P + 1 - memory**2

a, P = 0.0, 1.0
for row in Z[:t]:
    a, P = overnight(a, P)
    for j, z in enumerate(row):
        a, P = learn(a, P, j, z)
a, P = overnight(a, P)

def nowcast(a, P):
    doubt = np.sqrt(tie[-1]**2*P + noise[-1])
    return mean[-1] + sd[-1]*tie[-1]*a, sd[-1]*doubt

n, doubt = nowcast(a, P)
print(f"before any release {n:+.2f}")
print(f"  give or take {doubt:.2f}\n")
print("             expected  came weight    now")
for j, name in enumerate(list(series)[:-1]):
    due = mean[j] + sd[j]*tie[j]*a
    a, P = learn(a, P, j, Z[t, j])
    new, doubt = nowcast(a, P)
    weight = (new - n)/(X[t, j] - due)
    print(f"{name:12s} {due:+7.2f} {X[t, j]:+6.2f} {weight:+6.2f} "
          f"{new:+6.2f}")
    n = new
print(f"\noutput came in at {X[t, -1]:+.2f}")
print(f"the nowcast's doubt was {doubt:.2f}")
```

The bill rate moved it up. It had hardly changed, and that was better than feared: the model had expected a further cut of 0.54. In fact the rate had nowhere left to go. It stood at 0.1 %, and a model of changes does not know that zero is a floor.

Compare the weights with those of the quarter before. They are nearly the same. Investment weighs 0.05 both times. In the autumn it moved the nowcast by 0.01, and now by −0.51, because it fell ten points deeper than expected. The weights come from the past, the surprises from the day.

```python check
assert round(X[t, 1], 1) == 1.2 and round(X[t, 0], 1) == 0.1
moved = weight*(X[t, 4] - due)
assert name == "investment" and round(weight, 2) == 0.05
assert round(X[t, 4] - due) == -10 and round(moved, 2) == -0.51
assert round(d["tbilrate"].to_numpy()[t], 1) == 0.1
a, P = 0.0, 1.0
for row in Z[:t]:
    a, P = overnight(a, P)
    for j, z in enumerate(row):
        a, P = learn(a, P, j, z)
assert round(mean[0] + sd[0]*tie[0]*overnight(a, P)[0], 2) == -0.54
```

=== codechallenge | coint-nowcast-split | Two figures on one Friday
skills: coint.news
minutes: 12
level: advanced

The winter of 2008 once more. The nowcast of output stands at 0.12 %, but this time the bill rate and the unemployment rate come out together, on one Friday.

You know what the model expected of the two. You also know the variance matrix `C` of all three figures, given what was known on Thursday. Compute the weights `w`, the two `parts` of the revision, the new `nowcast`, and `doubt`, the standard deviation that is left.

```python starter
import numpy as np

before = 0.12
# changes of the bill rate and of unemployment
expected = np.array([-0.40, 0.23])
came = np.array([-1.05, 0.90])
# variances and covariances in the order output, bill rate, unemployment
C = np.array([[0.617, 0.284, -0.166],
              [0.284, 0.730, -0.095],
              [-0.166, -0.095, 0.090]])

w = ...
parts = ...
nowcast = ...
doubt = ...
```

```python tests
c, S = C[1:, 0], C[1:, 1:]
assert np.allclose(S @ w, c), "w solves S w = c"
assert np.allclose(parts, w*(came - expected)), "weight times surprise"
assert np.isclose(nowcast, before + (w*(came - expected)).sum()), \
    "the old nowcast plus both parts"
right = np.sqrt(C[0, 0] - c @ np.linalg.solve(S, c))
assert np.isclose(doubt, right), "variance of output less c' S^-1 c"
print(f"Bill rate {parts[0]:+.2f}, unemployment {parts[1]:+.2f}: "
      f"the nowcast falls from {before:.2f} to {nowcast:.2f}.")
print(f"The doubt shrinks from {np.sqrt(C[0, 0]):.2f} to {doubt:.2f}, "
      "and that was known on Thursday.")
print("Each figure alone would have had the weight "
      f"{c[0]/S[0, 0]:.2f} and {c[1]/S[1, 1]:.2f}.")
```

```python solution
import numpy as np

before = 0.12
expected = np.array([-0.40, 0.23])
came = np.array([-1.05, 0.90])
C = np.array([[0.617, 0.284, -0.166],
              [0.284, 0.730, -0.095],
              [-0.166, -0.095, 0.090]])

c, S = C[1:, 0], C[1:, 1:]
w = np.linalg.solve(S, c)
parts = w*(came - expected)
nowcast = before + parts.sum()
doubt = np.sqrt(C[0, 0] - c @ w)
```

hint: `c = C[1:, 0]` holds the covariances with output, `S = C[1:, 1:]` the variances of the releases.
hint: The weights solve S w = c: `np.linalg.solve(S, c)`. The parts are `w*(came - expected)`.
hint: What is left of the variance is `C[0, 0] - c @ w`. Take its root.
success: The diary took the two one after the other and arrived at −1.11 as well. There the bill rate came first and got 0.25 of the credit, here it gets 0.11.

=== quiz | coint-nowcast-bad | A fall that raised the nowcast
skills: coint.news
minutes: 3
level: advanced

Orders to factories fell by 2.0 % in March. Nothing else was published that day. In the model, orders have a positive weight. The nowcast of growth rose from 0.3 % to 0.4 %. What happened?

- [ ] The weight must have the wrong sign, since a fall cannot be good news. :: The sign is right. A fall is good news when a deeper one was expected.
- [ ] Growth and orders move against each other in recessions. :: The weight is given as positive. It is one number, in good times and bad.
- [ ] The nowcast corrected an earlier error of its own. :: A nowcast has no memory of its errors to correct. It moves by weight times surprise.
- [x] The model had expected orders to fall by more than 2.0 %. :: The surprise was positive, and a positive weight turns it into a rise.
hint: What does the weight multiply?
explain: The nowcast moves by the weight times what came less what was expected. The size of the figure alone says nothing.

=== numeric | coint-nowcast-weight | One release by hand
skills: coint.news
minutes: 4
level: advanced

The nowcast of growth stands at 0.4 %. Orders were expected to grow by 1.5 % and grew by 0.5 %. Given what was known, the covariance of output growth with orders is 0.30, and the variance of orders is 0.60. Where does the nowcast stand now?

answer: -0.1
tol: 0.01
unit: %
hint: With one release the weight is the covariance over the variance.
explain: The weight is 0.30/0.60 = 0.5. The surprise is 0.5 − 1.5 = −1.0. So the nowcast moves by −0.5, from 0.4 to −0.1.

```python check
answer = 0.4 + 0.30/0.60*(0.5 - 1.5)
```

=== multi | coint-nowcast-honest | What could you have known?
skills: coint.nowcasting
minutes: 5
level: advanced

You test how your nowcast of the fourth quarter of 2011 would have done on 15 November of that year. Which of these may go into it? Choose every one that may.

- [x] The unemployment rate for October as it was printed on 4 November :: It was out, and this is the number people saw.
- [ ] The unemployment rate for October from the file you loaded this morning :: Seasonal factors are recomputed every year, so today's number for that month may differ from the one in the news.
- [x] The bill rate of 14 November :: A market price is known the same day and is not revised.
- [ ] Output of the third quarter as it was revised the next summer :: On 15 November there was a first estimate. The revision belongs to the future.
- [ ] Each series divided by its standard deviation from 1960 to today :: The scale would know about 2020. Compute it from the snapshot as well.
- [x] Ties to the factor, estimated on the snapshot of 15 November :: The model may learn from everything that was published by then.
hint: Ask of each number whether it could have been written down that evening.
explain: Three things leak: later revisions, later publication, and later estimates of scales and coefficients. A snapshot of the day closes all three doors.

=== case | coint-nowcast-desk | A third better than the professionals
skills: coint.nowcasting, coint.news
minutes: 8
level: advanced

A young firm sells a nowcast of output growth. Its brochure says: "Our miss is a third smaller than that of professional forecasters." You ask for the table behind it, over 80 quarters.

| Typical miss, in points, measured against | First estimate | Latest figures |
|---|---|---|
| The firm's nowcast, tested on today's file | 0.41 | 0.28 |
| Professional forecasters, as published at the time | 0.30 | 0.43 |

step: What do you make of the claim?
- [x] The firm was fed revised data that nobody had at the time. :: It fits the file it was fed from. Against what was printed at the time it does worse.
- [ ] It holds, because the latest figures are the closest to the truth. :: They may be. But the firm was fed with the same revised data, and the professionals were not.
- [ ] It fails: 80 quarters are too few to compare. :: They are few, and a gap from 0.41 to 0.30 would still need an explanation.
- [ ] It holds for one column and fails for the other: half true. :: Neither column is a fair race, because the two runners were given different data.
explain: Look for the direction of the leak. Revised inputs predict revised output well, since the same office revised both with the same late information.

step: What do you ask the firm for?
- [ ] The same table with more series in the model. :: More series from today's file add more of what nobody knew.
- [ ] A test that shows the difference is significant. :: A precise answer to an unfair question is still unfair.
- [x] The same test on each day's snapshot, with the target named first. :: Then both sides know the same things and aim at the same figure.
explain: Name the target first. First estimates move markets and final figures describe the economy, and a nowcast can aim at only one.

step: On snapshots the firm misses the first estimate by 0.34, the professionals by 0.30. But the firm's figure comes out three weeks earlier. What may the brochure say?
- [ ] "As good as the professionals, and earlier." :: 0.34 is not 0.30, and nothing here shows that the gap is luck.
- [ ] Nothing, since it lost the race. :: It lost a race in which the other side started three weeks later and knew more.
- [x] "Three weeks earlier, at the price of a slightly larger miss." :: That is what the numbers say, and it is worth something.
explain: The value of a nowcast is accuracy at a date. Compare it with what others knew on the same day, or print both dates.
