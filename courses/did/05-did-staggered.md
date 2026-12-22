---
course: did
module: did-staggered
title: 5 · What two-way fixed effects average
summary: When states adopt a law at different times, the usual regression uses states that already have it as controls, and can turn a gain into a loss.
---

=== read | did-staggered-minus | Every effect is a gain. The regression reports a loss
skills: did.staggered-adoption, did.forbidden-comparisons
minutes: 9
level: advanced
figure: did-hands/staggered

The Sunday law works, and other states copy it. Fifteen pass it in 2004, fifteen more in 2011. In every one of them staff rises. A shop gains 0.3 people in the first year, 0.6 in the second, 0.9 in the third, as it learns to use the extra day. Over all states and years with the law, the average gain is 2.31.

You have the yearly average of all thirty states, from 2001 to 2020, without a speck of noise. You run the regression everybody runs. It has a dummy for each state, a dummy for each year, and one for "the law is in force here now". It is called **two-way fixed effects**, and it answers

$$
\hat\beta = -0.42.
$$

A loss, from thirty gains. Give every state noise of 0.4 a year and the standard error is about 0.07, so the loss is "highly significant".

## The whole regression on one line

With two waves of states, there are only two comparisons that the regression can learn from.

**The early wave against the late one, before the late one starts.** From 2004 to 2010 the early states have the law and the late states do not. Their gain grows from 0.3 to 2.1, so on average the comparison says +1.2. That is right.

**The late wave against the early one, after 2011.** Now the late states begin, and the early states serve as the control group. But the early states are not standing still. Between the two periods their own gain climbs from 1.2 to 3.75. The late states gain 1.65 on average, and the comparison takes 2.55 away from it: −0.90.

Now average the two. The first counts for the 3 years before 2004, the second for the 10 years from 2011 on:

$$
\frac{3 \times 1.2 + 10 \times (-0.90)}{13} = -0.42.
$$

That is the regression, to the last digit. The next lesson proves that it always works like this.

::: statement The forbidden comparison
Two waves adopt a lasting treatment, early and late. Nobody anticipates it, and without it both would have moved in parallel. Compare the late wave's change, from the years between the two dates to the years after, with the early wave's change over the same years. The difference in differences equals

$$ {#eq:forbidden}
\begin{aligned}
&\text{the late wave's average effect after its date}\\
&\quad - \text{ the growth of the early wave's effect.}
\end{aligned}
$$

It is the late wave's effect only if the early wave's effect is equally large, on average, in both spans of years. An effect that still grows breaks this.
:::

::: proof One line for each wave
Let $m$ be the change that both waves would have had without any law, the same for both by parallel trends. Let $\bar\tau_e^{\,b}$ be the early wave's average effect between the two dates, and $\bar\tau_e^{\,a}$ its average effect after them. Let $\bar\tau_\ell^{\,a}$ be the late wave's average effect after.

The late wave goes from no effect to $\bar\tau_\ell^{\,a}$, so its outcome changes by $m + \bar\tau_\ell^{\,a}$. The early wave has the law in both windows, so its outcome changes by $m + \bar\tau_e^{\,a} - \bar\tau_e^{\,b}$. Subtract:

$$
\bar\tau_\ell^{\,a} - (\bar\tau_e^{\,a} - \bar\tau_e^{\,b}).
$$

The common change $m$ is gone, and the bracket is the growth of the early effect.
:::

An already treated state is a poor stand-in for life without the law. It shows how staff moves in a state that has the law and is still adjusting to it. Subtract that, and you punish the late states for the success of the early ones.

::: example Ten states that never pass it
Suppose ten more states never adopt the law. They are clean controls in every year, and the regression on all forty states now says +0.86. The sign is right again. The size is little more than a third of the truth, because the forbidden comparison is still in there with 37 % of the weight. States that never adopt dilute the fault. They do not remove it.
:::

::: pitfall What it looks like in output
Nothing warns you. The coefficient has a small standard error, the fit is excellent, and the residuals look like residuals. One sign can be seen by whoever looks for it. Drop the last five years, in which the gains were largest. An honest average must fall, here from 2.31 to 1.64. The regression *rises*, from −0.42 to −0.11. An estimate that improves when you throw the successes away is subtracting them.
:::

::: practice Look at the calendar first
- Draw a grid: states down, years across, the law shaded. Count the states that never adopt and the dates that differ.
- One date and a control group that never adopts: the regression is the two-by-two of [module 2](/lab/difference-in-differences/#did-2x2-01), and it is safe.
- Several dates: ask whether the effect could still be growing when the next wave starts. It usually could.
:::

```python check
import numpy as np
year = np.arange(2001, 2021)
def run(law, last=2020):
    keep = year <= last
    y = year[keep]
    law = np.asarray(law)
    since = np.clip(y - law[:, None] + 1, 0, None)
    e, d = 0.3*since, (since > 0)*1.0
    r = d - d.mean(1, keepdims=True) - d.mean(0) + d.mean()
    return (r*e).sum()/(r*d).sum(), e[d > 0].mean()
b, truth = run([2004]*15 + [2011]*15)
assert round(b, 2) == -0.42 and round(truth, 2) == 2.31
assert abs((3*1.2 + 10*(-0.9))/13 - b) < 1e-12
early = lambda y: 0.3*(y - 2003)
assert np.isclose(early(np.arange(2004, 2011)).mean(), 1.2)
assert np.isclose(early(np.arange(2011, 2021)).mean(), 3.75)
assert np.isclose(0.3*np.arange(1, 11).mean(), 1.65)
b40, _ = run([2004]*15 + [2011]*15 + [9999]*10)
assert round(b40, 2) == 0.86 and 0.36 < b40/truth < 0.38
short, honest = run([2004]*15 + [2011]*15, 2015)
assert round(short, 2) == -0.11 and round(honest, 2) == 1.64
D = (year >= np.repeat([2004, 2011], 15)[:, None])*1.0
r = D - D.mean(1, keepdims=True) - D.mean(0) + D.mean()
assert round(0.4/np.sqrt((r**2).sum()), 2) == 0.07
```

=== interactive | did-staggered-dial | Let the effect grow and watch the sign turn
skills: did.forbidden-comparisons
minutes: 6
level: advanced
param: first | Gain in the first year | 0 to 3 by 0.1 | 0.3
param: grows | Growth of the gain each year | 0 to 0.6 by 0.05 | 0.3
param: second | Year the second wave starts | 2006 to 2018 by 1 | 2011
param: never | States that never pass the law | 0 to 30 by 1 | 0

There is no noise here, and no gain is ever negative. Take the growth down to zero first: where does the regression land? Then let the gain grow, and bring in states that never adopt. Will enough of them bring the regression to the truth?

```python
import numpy as np
import matplotlib.pyplot as plt

first, grows = {{first}}, {{grows}}
second, never = int({{second}}), int({{never}})
year = np.arange(2001, 2021)
law = np.repeat([2004, second, 9999], [15, 15, never])
lawful = year >= law[:, None]
gain = np.where(lawful, first + grows*(year - law[:, None]), 0.0)

# Take out each state's mean and each year's mean. State and year
# effects vanish in this step, so the gains are all it takes.
rest = lawful - lawful.mean(1, keepdims=True) - lawful.mean(0)
rest = rest + lawful.mean()
twoway = (rest*gain).sum()/(rest*lawful).sum()
truth = gain[lawful].mean()

plt.figure(figsize=(6, 3.7))
for start, width in ((2004, 2.4), (second, 1.2)):
    on = year >= start
    plt.plot(year[on], first + grows*(year[on] - start),
             color="C0", lw=width)
plt.axhline(0, color="C3", lw=0.8)
plt.axhline(truth, color="C3", ls=":", label="average gain")
plt.axhline(twoway, color="C1", lw=2, label="two-way regression")
plt.xticks([2001, 2005, 2010, 2015, 2020])
plt.xlabel("sloping lines: what the law adds in each wave")
plt.ylabel("staff a shop")
plt.ylim(min(twoway, 0) - 0.8, None)
plt.legend()
print(f"average gain {truth:+.2f}, two-way regression {twoway:+.2f}")
```

With a gain that never grows, the regression is right for every calendar. With growth it needs help, and states that never adopt give it slowly. Twenty of them bring it to about half of the average gain.

No number of them brings it all the way. With thousands it would stop at 2.00, short of 2.31. By then the forbidden comparison has no weight left, and only clean ones remain. But the calendar still sets their weights, and it favours the second wave, which has gained less. The next lesson says how.

```python check
def fitted(never, grows=0.3, second=2011):
    law = np.repeat([2004, second, 9999], [15, 15, never])
    on = year >= law[:, None]
    gain = np.where(on, 0.3 + grows*(year - law[:, None]), 0.0)
    r = on - on.mean(1, keepdims=True) - on.mean(0) + on.mean()
    return (r*gain).sum()/(r*on).sum(), gain[on].mean()
assert np.allclose(np.round(fitted(0), 2), [-0.42, 2.31])
assert 0.5 < fitted(20)[0]/fitted(20)[1] < 0.57
assert round(fitted(20000)[0], 2) == 2.00
for second in (2006, 2011, 2018):
    assert np.isclose(*fitted(5, 0.0, second))
```

=== read | did-staggered-pairs | An average of every two-by-two
skills: did.forbidden-comparisons
minutes: 11
level: advanced

The line of arithmetic in the last lesson was no accident. In 2018 Andrew Goodman-Bacon circulated a paper which shows that the two-way estimate is always a weighted average of all the two-by-two comparisons in the data [@goodmanbacon2021]. The weights have a form you can carry in your head.

::: statement The regression is an average of two-by-twos
A balanced panel has groups of units, each with its own date of adoption. One group may never adopt. Treatment, once begun, lasts. Take an early group $e$ and a later group $\ell$, with $n_e$ and $n_\ell$ units. Let $T_b$, $T_m$ and $T_a$ count the periods before, between and after the two dates. The two-way estimate is the weighted average of these differences in differences:

| Treated | Control | Windows | Weight |
|---|---|---|---|
| $e$ | $\ell$, not yet treated | before, between | $n_e\,n_\ell\,T_b\,T_m$ |
| $\ell$ | $e$, already treated | between, after | $n_e\,n_\ell\,T_m\,T_a$ |

over all pairs of groups, with the weights divided by their sum.
:::

Size times size, times the two windows. If the second group never adopts, $T_a = 0$ and only the clean comparison remains.

Read the weights once more. They are made of the calendar and the number of states, and of nothing else. They favour large groups and long windows. That is wise while there is one effect to measure, because such comparisons are the precise ones. It is not wise when effects differ, because then precision decides whose effect you report. End the sample a few years earlier and every weight changes, though no state did anything new.

::: proof Regression, pairs, windows
**The regression as a covariance.** Let $D_{it} = 1$ when unit $i$ is treated in period $t$. Take unit means and period means out of $D$ and of $y$, and write the results with a tilde. By the [theorem of Frisch, Waugh and Lovell](/lab/ordinary-least-squares/#ols-controls-leftover),

$$
\hat\beta = \frac{\sum_{it} \tilde D_{it}\,\tilde y_{it}}{\sum_{it} \tilde D_{it}^2}.
$$

**From units to pairs.** Fix a period. After the unit means are out, let $a_i$ and $b_i$ be what is left of $D$ and $y$. Taking out the period mean and summing products is the same as summing over pairs:

$$ {#eq:pairs}
\sum_i (a_i - \bar a)(b_i - \bar b) = \frac{1}{n}\sum_{i<j} (a_i - a_j)(b_i - b_j).
$$

Multiply out the right side to see it. Units of one group share $D$, so a pair counts only when its groups differ. Now sum over the periods. The groups $e$ and $\ell$ have two gaps: the treatment gap $D_e - D_\ell$ and the outcome gap $g_t = \bar y_{et} - \bar y_{\ell t}$. Their pairs contribute $n_e n_\ell$ times the covariation of these two gaps over time. So $\hat\beta$ is a weighted average of slopes, one for each pair of groups: $g_t$ on the treatment gap. The weight is $n_e n_\ell$ times the variation of the treatment gap over time.

**From pairs to windows.** The treatment gap of a pair is 1 between the two dates and 0 before and after. The slope on such a dummy is the mean of $g$ between, less its mean in all other periods. Its variation is $T_m(T_b + T_a)/T$. Their product is

$$
\begin{aligned}
&\tfrac{T_m}{T}\big[(T_b + T_a)\,\bar g_m - T_b\,\bar g_b - T_a\,\bar g_a\big]\\
&\quad= \tfrac{1}{T}\big[T_b T_m(\bar g_m - \bar g_b) + T_m T_a(\bar g_m - \bar g_a)\big].
\end{aligned}
$$

The first bracket is the difference in differences with $e$ treated and $\ell$ as control. The second is $\bar g_m - \bar g_a$: the change of $\ell$ less the change of $e$, from between to after. That is the one with $\ell$ treated and $e$, already treated, as control. The weights are those in the table.
:::

::: example Forty states, four comparisons
| Treated | Control | Weight | Difference in differences |
|---|---|---|---|
| 2004 | never | 0.18 | 2.70 |
| 2011 | never | 0.35 | 1.65 |
| 2004 | 2011, not yet | 0.11 | 1.20 |
| 2011 | 2004, already | 0.37 | −0.90 |
| Two-way regression | | 1.00 | 0.86 |

The largest weight goes to the comparison nobody would have chosen. Check one weight by hand. The last pair has 15 × 15 pairs of states, 7 years between and 10 after: 15,750. All four add up to 43,125.
:::

::: practice Print the table
Packages for R and Stata print this decomposition under Goodman-Bacon's name, and the next stage does it in thirty lines. Report the total weight on already treated controls. If it is a few per cent, the regression and its modern rivals will usually agree. If it is a third, they answer different questions.
:::

```python check
import numpy as np
w = {"2004 never": 15*10*3*17, "2011 never": 15*10*10*10,
     "clean": 15*15*3*7, "forbidden": 15*15*7*10}
total = sum(w.values())
assert total == 43125 and w["forbidden"] == 15750
share = {k: v/total for k, v in w.items()}
assert [round(share[k], 2) for k in share] == [0.18, 0.35, 0.11, 0.37]
did = {"2004 never": 2.7, "2011 never": 1.65, "clean": 1.2, "forbidden": -0.9}
assert round(sum(share[k]*did[k] for k in did), 2) == 0.86
rng = np.random.default_rng(0)
a, b = rng.normal(size=(2, 9))
pairs = sum((a[i] - a[j])*(b[i] - b[j]) for i in range(9) for j in range(i))
assert np.isclose(((a - a.mean())*(b - b.mean())).sum(), pairs/9)
```

=== code | did-staggered-apart | Take a regression apart
skills: did.forbidden-comparisons, did.staggered-adoption
minutes: 11
level: advanced

The forty states again, now with noise, as you would receive them. The truth is known because they are simulated: the average gain is 2.31. First the regression that everybody runs, then every comparison inside it. Which of the four differences in differences do you expect to be furthest from any true gain?

```python
import itertools
import numpy as np
import pandas as pd
import statsmodels.formula.api as smf

rng = np.random.default_rng(7)
year = np.arange(2001, 2021)
# How many states pass the law, and when; 9999 stands for never.
waves = {2004: 15, 2011: 15, 9999: 10}
law = np.repeat(list(waves), list(waves.values()))
n = len(law)
gain = 0.3*np.clip(year - law[:, None] + 1, 0, None)
usual = rng.normal(20, 3, (n, 1)) + 0.2*(year - 2001)
staff = usual + gain + rng.normal(0, 0.4, (n, 20))

d = pd.DataFrame({"staff": staff.ravel(),
                  "lawful": (gain > 0).ravel().astype(int),
                  "state": np.repeat(np.arange(n), 20),
                  "year": np.tile(year, n)})
fit = smf.ols("staff ~ lawful + C(state) + C(year)", d).fit(
    cov_type="cluster", cov_kwds={"groups": d["state"]})

rows = []
for early, late in itertools.combinations(waves, 2):
    e, l = law == early, law == late
    gap = staff[e].mean(0) - staff[l].mean(0)
    before, after = year < early, year >= late
    between = ~before & ~after
    states = e.sum()*l.sum()
    name = "never" if late == 9999 else f"{late}, not yet"
    rows.append((early, name, states*before.sum()*between.sum(),
                 gap[between].mean() - gap[before].mean()))
    if after.any():
        rows.append((late, f"{early}, already",
                     states*between.sum()*after.sum(),
                     gap[between].mean() - gap[after].mean()))

t = pd.DataFrame(rows, columns=["treated", "control", "weight", "did"])
t["weight"] /= t["weight"].sum()
print(t.round(2).to_string(index=False))
print(f"\ntheir weighted average {(t['weight']*t['did']).sum():.4f}")
print(f"two-way regression     {fit.params['lawful']:.4f}"
      f"  (se {fit.bse['lawful']:.2f})")
print(f"average true gain      {gain[gain > 0].mean():.2f}")
```

The two numbers agree in every decimal: the regression *is* that table. Three comparisons are honest estimates of some gain. The fourth is negative although nobody lost anything.

The standard error of 0.24 is not made by the noise. With none at all it would still be above 0.2: the groups of states do not share one effect, and clustering counts that too.

Now take the ten states that never pass the law out of `waves`. Two of the three clean comparisons go with them, and the estimate falls below zero.

```python check
assert abs((t["weight"]*t["did"]).sum() - fit.params["lawful"]) < 1e-8
assert t["did"].min() < 0 and (t["did"] > 0).sum() == 3
# the clustered error with no noise at all
r, g = [a - a.mean(1, keepdims=True) - a.mean(0) + a.mean()
        for a in ((gain > 0)*1.0, gain)]
e = g - (r*g).sum()/(r*r).sum()*r
still = np.sqrt(((r*e).sum(1)**2).sum())/(r*r).sum()
assert abs(still - 0.22) < 0.005 and round(fit.bse["lawful"], 2) == 0.24
```

=== read | did-staggered-weights | The years that count against you
skills: did.twfe-weights
minutes: 9
level: advanced

There is a second way to look at the same regression, and it is the one referees quote. Forget pairs of groups. Ask of every state and every year under the law: how much does its gain count in the final number?

::: statement Which gains count, and with what sign
In a balanced panel, unit $i$ is treated in a share $\bar D_i$ of the periods. In period $t$ a share $\bar D_t$ of the units is treated. Of all cells, a share $\bar D$ is treated. Let parallel trends hold, and let nobody anticipate the treatment or feel that of others. Then

$$ {#eq:weights}
\E[\hat\beta] = \sum_{\text{treated } it} w_{it}\,\tau_{it}, \qquad w_{it} \propto 1 - \bar D_i - \bar D_t + \bar D,
$$

where $\tau_{it}$ is the effect on unit $i$ in period $t$ and the weights add up to one. A treated cell counts **negatively** when $\bar D_i + \bar D_t > 1 + \bar D$.
:::

::: proof What two sets of dummies leave of the treatment
Without the treatment the expected outcome is $\alpha_i + \lambda_t$, by parallel trends. So $\E[y_{it}] = \alpha_i + \lambda_t + D_{it}\,\tau_{it}$.

The regression uses $\tilde D_{it} = D_{it} - \bar D_i - \bar D_t + \bar D$, the treatment with unit and period means taken out. It sums to zero over every unit and over every period, so $\alpha_i$ and $\lambda_t$ drop out of the numerator:

$$
\E[\hat\beta] = \frac{\sum_{it} \tilde D_{it}\,D_{it}\,\tau_{it}}{\sum_{it} \tilde D_{it}\,D_{it}}.
$$

Only treated cells are left, and for them $\tilde D_{it} = 1 - \bar D_i - \bar D_t + \bar D$. Divide by the sum and the weights are those of [eq:weights].
:::

The rule is easy to say. Weight is small, or below zero, for states that are treated most of the time, in years when most states are treated. In the forty states that is the early wave from 2011 on: 150 of the 405 treated state-years. There the law works best, with gains of 2.4 to 5.1 people a shop, and there every extra person *lowers* the estimate.

De Chaisemartin and D'Haultfœuille proved this kind of result and drew the uncomfortable conclusion. The coefficient can be negative while every single effect is positive [@dechaisemartin2020]. You have seen it happen.

## How much should you worry?

Two-way fixed effects are not a rare habit. Of the 100 most cited papers that the American Economic Review published from 2015 to 2019, 26 estimate such regressions [@dechaisemartin2022]. Two groups of authors went back to published work, and it is fair to read them together.

- Baker, Larcker and Wang went back to published results of the kind found in finance and accounting. In many cases the estimates that avoid forbidden comparisons differ substantially from the printed ones [@baker2022].
- Chiu, Lan, Liu and Xu re-analysed 49 studies from leading journals in political science with six modern estimators. They found results that are qualitatively similar but highly variable. Many of the studies lack evidence for parallel trends, and many have too little power [@chiu2025].

Both can be true. The weights come from the calendar, and the harm depends on how effects grow. Where effects settle at once, little is lost. States that never adopt help too, but slowly, as the dial showed.

::: pitfall A negative weight is not yet a wrong answer
If every effect is the same number, any weights that add up to one return that number, negative ones too. The regression fails when weights and effects move together: the later the year, the larger the gain and the smaller the weight. So look at both. The share of negative weights alone convicts nobody.
:::

::: practice What to write
1. Give the calendar: how many adopt when, how many never.
2. Give the share of treated cells with a negative weight, and which ones they are.
3. Make an estimator with clean comparisons the main result: they are the subject of [module 6](/lab/difference-in-differences/#did-modern-clean). Print the two-way coefficient beside it, for the reader who knows the old papers.
4. If the two agree, say so in one sentence. If they do not, the table of comparisons explains why.
:::

```python check
import numpy as np
year = np.arange(2001, 2021)
law = np.repeat([2004, 2011, 9999], [15, 15, 10])
D = (year >= law[:, None])*1.0
r = D - D.mean(1, keepdims=True) - D.mean(0) + D.mean()
neg = (r < 0) & (D > 0)
assert neg.sum() == 150 and (D > 0).sum() == 405
assert not neg[15:].any() and not neg[:, year < 2011].any()
gain = 0.3*np.clip(year - law[:, None] + 1, 0, None)
assert np.isclose(gain[neg].min(), 2.4) and np.isclose(gain[neg].max(), 5.1)
```

=== codechallenge | did-staggered-against | Which state-years count against?
skills: did.twfe-weights
minutes: 12
level: advanced

Twelve states, 2000 to 2014, with the year each passed a law on food labels. Two never did. Before you see any outcome you can say which gains the two-way regression will count, and with what sign. Compute the weight of every state-year as `weight`: zero where there is no law, and adding up to one. Then compute `against`, the share of treated state-years whose weight is negative.

```python starter
import numpy as np

year = np.arange(2000, 2015)
law = np.array([2002, 2002, 2003, 2003, 2003, 2005, 2006, 2006,
                2009, 2012, 9999, 9999])
D = (year >= law[:, None]).astype(float)

# D without its state means and its year means
rest = ...
# one number a state-year, zero where D is zero
weight = ...
against = ...
```

```python tests
r = D - D.mean(1, keepdims=True) - D.mean(0) + D.mean()
assert np.allclose(rest, r), "rest: add the overall mean back once"
w = r*D/(r*D).sum()
assert np.isclose(np.sum(weight), 1), "the weights must add up to one"
assert np.allclose(weight, w), "only treated state-years carry weight"
right = (w < 0).sum()/D.sum()
assert np.isclose(against, right), "divide by the treated state-years"
who = sorted({int(law[i]) for i, t in zip(*np.where(w < 0))})
print(f"{against:.0%} of the state-years under the law count negatively.")
print(f"They belong to the states of {who[0]} to {who[-1]}, from "
      f"{year[(w < 0).any(0)].min()} on.")
```

```python solution
import numpy as np

year = np.arange(2000, 2015)
law = np.array([2002, 2002, 2003, 2003, 2003, 2005, 2006, 2006,
                2009, 2012, 9999, 9999])
D = (year >= law[:, None]).astype(float)

rest = D - D.mean(1, keepdims=True) - D.mean(0) + D.mean()
weight = rest*D/(rest*D).sum()
against = (weight < 0).sum()/D.sum()
```

hint: The mean of each state is `D.mean(1, keepdims=True)`, the mean of each year is `D.mean(0)`.
hint: Taking out both means takes the overall mean out twice, so add `D.mean()` back.
hint: `rest*D` keeps the treated cells. Divide by its sum.
success: You found the trouble in the calendar, before a single outcome was collected.

=== quiz | did-staggered-control | Who may stand in?
skills: did.staggered-adoption
minutes: 3
level: advanced

You want the effect of a law on Ohio in the three years after Ohio passed it in 2010. Its effect on others is thought to build up over a decade. Which states may serve as controls?

- [ ] Every other state, because more controls mean less noise :: Some of them are still moving because of the law itself. More of them only makes the wrong answer precise.
- [ ] States that passed the law in 2008, since they resemble Ohio most :: They resemble Ohio in taste, but their staff is still climbing because of the law, and that climb would be subtracted.
- [x] States that never pass it and states that pass it after 2013 :: Until 2013 none of them has the law, so their change shows life without it.
- [ ] Only states that never pass it, whatever the design :: These are safe, but throwing away the not-yet-treated wastes information that is just as clean here.
hint: Ask of each group what its own change from 2009 to 2013 contains.
explain: A control must be untreated in every year of the comparison. Not yet is as good as never, as long as the window closes before the control adopts.

=== numeric | did-staggered-average | Three numbers and a calendar
skills: did.forbidden-comparisons
minutes: 5
level: advanced

Two waves of ten counties each are watched for 12 years, and no county stays untreated. The first wave starts after 4 years, the second 6 years later, so 2 years remain. The clean comparison gives +3.0. The one with already treated controls gives −1.5. What does the two-way regression report?

answer: 1.5
tol: 0.01
hint: The sizes are equal, so only the windows matter: before × between against between × after.
explain: The weights are 4 × 6 and 6 × 2, that is two thirds and one third. So (2 × 3.0 − 1.5) / 3 = 1.5. The windows favour the clean comparison here, because the sample stops soon after the second wave.

```python check
clean, forbidden = 4*6, 6*2
answer = (clean*3.0 + forbidden*(-1.5))/(clean + forbidden)
```

=== truefalse | did-staggered-single | One date for everybody
skills: did.twfe-weights
minutes: 2
level: advanced

Twenty states adopt a law on the same day and twenty never do. The effect grows every year. Then the two-way regression gives no treated state-year a negative weight.

answer: true
hint: Put a single date into the rule for the weight.
explain: With one date, the rule gives every treated cell the same positive weight. The estimate is then the plain average of the gains over the years you watched. Growth makes that average depend on the years, but it is no error.

=== case | did-staggered-leave | "Paid leave did nothing"
skills: did.staggered-adoption, did.forbidden-comparisons
minutes: 7
level: advanced

A report studies a law on paid sick leave. Thirty-four states pass it between 2005 and 2015, six never do. The outcome is the share of workers who go to work with a fever, in points. The two-way regression says −0.36 with a standard error of 0.31, and the title is "Paid leave did nothing". The appendix has this table.

| Comparison | Weight | Average difference in differences |
|---|---|---|
| Adopters against states that never adopt | 0.15 | −2.2 |
| Earlier against later, not yet adopted | 0.24 | −1.9 |
| Later against earlier, already adopted | 0.61 | +0.7 |
| Two-way regression | 1.00 | −0.36 |

step: What does the table say about the title?
- [ ] It supports it: the average is near zero and not significant. :: The average is near zero because two clean results are drowned by one that measures something else.
- [x] It contradicts it: both clean rows find about two points less. :: The near zero is made by the third row, which mixes the law's effect with the further progress of early adopters.
- [ ] It says that the law works in early states and harms in late ones. :: The third row is not an effect on late states. It is their effect less the growth of the early states' effect.
explain: Read the rows before the sum. Two rows compare adopters with states that had no law in the window, and they agree.

step: Which explanation fits the +0.7 in the third row?
- [x] Early adopters are still improving, and by more than the newcomers. :: With falling fever at work in both, the control's fall is the larger one, and the difference turns positive.
- [ ] Late adopters passed a harmful version of the law, unlike the early ones. :: The first row holds late adopters against clean controls as well, and finds a fall.
- [ ] Noise: 0.7 is small beside −2.2 and −1.9. :: It is noise in part, but the row holds 61 % of the weight and its sign is what growth in the effect predicts.
explain: An effect that builds up over years makes already treated states run ahead. Used as controls, they make newcomers look like losers.

step: What do you ask the authors to do?
- [ ] Add state-specific time trends to the regression. :: The trends would soak up the growing effect itself and make the answer smaller still.
- [ ] Drop the six states that never adopt, since they differ from the rest. :: That removes one of the two clean sources and hands more weight to the third row.
- [x] Compare each wave with states that have no law in those years. :: That is the first two rows. Then average them with weights that a reader can judge.
explain: The repair is not a cleverer regression. It is to stop using treated states as controls, and to choose the average instead of inheriting it.
