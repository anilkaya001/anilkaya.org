---
course: logit
module: logit-interpreting-coefficients
title: 3 · What an odds ratio says
summary: A logit prints odds ratios. What they mean for a person, why readers get them wrong, and why they move when nothing about the effect has changed.
---

=== read | logit-interpreting-coefficients-01 | Same students, five headlines
skills: logit.odds-ratios, logit.marginal-effects
minutes: 10
level: applied
figure: logit/slope

Eighteen students learned economics the old way, and 3 of them improved their grade. Fourteen learned it a new way, and 8 improved [@spector1980]. Here are five headlines.

- Of 100 students 57 improve instead of 17, which is 40 points more.
- The chance to improve is 3.4 times as large.
- The chance of no improvement is halved, from 83 to 43 %.
- One more student improves for every 2.5 who are taught the new way.
- The odds of improving are 6.7 times as large: 8 to 6 instead of 3 to 15.

All five are true. The last is the one that a logit prints: its coefficient is 1.90, and $e^{1.90} = 6.7$. It is also the one that readers take for the second, "nearly seven times as likely".

::: statement From an odds ratio to a chance
The odds of an event with chance $p$ are $p/(1-p)$. A regressor that enters a logit once, in no square and no product, multiplies them by the odds ratio $\text{OR} = e^{\beta}$ for each unit more. It does so for everybody and at every level of the other regressors. Somebody with the chance $p_0$ moves to

$$ {#eq:move}
\begin{aligned}
p_1 &= \frac{\text{OR}\; p_0}{1 - p_0 + \text{OR}\; p_0},\\[4pt]
\frac{p_1}{p_0} &= \frac{\text{OR}}{1 - p_0 + \text{OR}\; p_0}.
\end{aligned}
$$
:::

::: proof Two lines
In a logit the log-odds are $x'\beta$. One unit more of the regressor adds $\beta$ to them, which multiplies the odds by $e^{\beta}$. Now solve $p_1/(1-p_1) = \text{OR}\; p_0/(1-p_0)$ for $p_1$.
:::

What that does to a chance depends on where the chance was before. Here is an odds ratio of 2.

| Chance before | 1 % | 10 % | 50 % | 90 % |
|---|---|---|---|---|
| Chance after | 2.0 % | 18.2 % | 66.7 % | 94.7 % |
| Points gained | 1.0 | 8.2 | 16.7 | 4.7 |
| Times as likely | 1.98 | 1.82 | 1.33 | 1.05 |

**"Twice the odds" means "twice as likely" only for rare events.** Elsewhere the odds ratio exaggerates [@davies1998]. In February 1999 a medical journal reported how doctors treat actors who play patients with chest pain. The odds of being sent to a certain test were 0.60 times as large for women as for men, and for black as for white patients [@schulman1999]. Most large newspapers carried the story. In July three doctors explained in the same journal why the results had been overstated [@schwartz1999]. The arithmetic takes one line: if nine in ten are sent, an odds ratio of 0.60 means that 84 % are sent instead of 90.

Why does anybody use odds ratios, then? For three good reasons.

- They never leave the range. "Three times as likely" cannot be said of a person whose chance is 50 %.
- They do not care which answer is called a yes. The odds of failing are divided by the same 6.7. The ratio of chances is 3.4 for success and 0.51 for failure, two numbers with no link.
- They survive when people were picked by the outcome, as in studies that start from the ill [@prentice1979].

## Points, for everybody

What a reader can use is the change in the chance. In a logit it differs from person to person. So work it out for each and take the average, which software prints as the **average marginal effect**. Other software puts the average person into the formula instead. That person may not exist, and on a curve the two numbers differ.

::: statement The average effect
For a treatment $d$, take everybody in the sample, switch the treatment on and off, and average the difference:

$$ {#eq:ame}
\frac1n \sum_{i=1}^n \Big\{ \hat p(1, x_i) - \hat p(0, x_i) \Big\}.
$$

For a regressor that moves smoothly, average the slopes $\hat\beta\,\hat p_i(1-\hat p_i)$. A treatment with coefficient $\beta$ moves nobody's chance by more than $\tanh(\abs{\beta}/4)$, and no slope is steeper than $\abs{\beta}/4$.
:::

::: proof The ceiling
Let $\Lambda(t) = 1/(1+e^{-t})$, whose slope is $\Lambda(1-\Lambda)$. The slope is largest at $\Lambda = \frac12$, where it is $\frac14$. That settles the smooth case.

A treated person goes from $\Lambda(t)$ to $\Lambda(t+\beta)$. Take $\beta > 0$; a negative one turns gains into losses. The gain is largest where the curve is equally steep at both ends. The slope is the same at $t$ and $-t$, so this happens at $t = -\beta/2$. The gain there is $\Lambda(\beta/2) - \Lambda(-\beta/2) = \tanh(\beta/4)$.
:::

So **divide a coefficient by four, and you have a ceiling in points.** In the picture beside this lesson an hour of study has the coefficient 1.45. So the curve nowhere climbs faster than 36 points an hour. On average over the students it climbs 16.

::: pitfall No product, and still an interaction
A discount doubles the odds of buying, for everybody. Of 100 newcomers 4 buy instead of 2, and of 100 regulars 57 instead of 40. That is two more buyers here and seventeen there, although the model holds no product of discount and regular.

Now let the product have a negative coefficient, so that the odds ratio of the regulars is only 1.6. They still gain twelve buyers. The sign of a product does not say who gains more. Compare the gains, with errors of their own [@norton2004].
:::

::: practice What to write
- Both chances and their difference, "57 instead of 17 of 100". The [delta method](/lab/statistical-foundations-simulation-asymptotics/#foundations-influence-delta) gives the interval.
- The chance without the treatment. With it a reader can turn each of the five headlines into the others.
- The odds ratio, if your field expects it, with the list of what was held fixed.
:::

```python check
import numpy as np
import statsmodels.api as sm
d = sm.datasets.spector.load_pandas().data
t = d.groupby("PSI").GRADE.agg(["sum", "count"])
assert t.values.tolist() == [[3, 18], [8, 14]]
old, new = 3/18, 8/14
assert (round(100*old), round(100*new)) == (17, 57)
assert round(new/old, 1) == 3.4 and round((1 - new)/(1 - old), 2) == 0.51
assert (round(100*(1 - old)), round(100*(1 - new))) == (83, 43)
ratio = (8/6)/(3/15)
assert round(ratio, 1) == 6.7 and round(1/(new - old), 1) == 2.5
fit = sm.Logit(d.GRADE, sm.add_constant(d.PSI)).fit(disp=0)
assert round(fit.params.PSI, 2) == 1.90 and abs(np.exp(1.90) - 6.7) < 0.02
def after(p, OR):
    return OR*p/(1 - p + OR*p)
p = np.array([0.01, 0.1, 0.5, 0.9])
assert np.allclose(np.round(100*after(p, 2), 1), [2.0, 18.2, 66.7, 94.7])
assert np.allclose(np.round(100*(after(p, 2) - p), 1), [1, 8.2, 16.7, 4.7])
assert np.allclose(np.round(after(p, 2)/p, 2), [1.98, 1.82, 1.33, 1.05])
assert round(100*after(0.9, 0.60)) == 84
# the discount
assert [round(100*after(q, 2)) for q in (0.02, 0.40)] == [4, 57]
assert [round(100*(after(q, 2) - q)) for q in (0.02, 0.40)] == [2, 17]
assert round(100*(after(0.40, 1.6) - 0.40)) == 12
# the ceiling
for b in (0.3, 1, 2.4, 5):
    start = np.linspace(0.0005, 0.9995, 2000)
    top = (after(start, np.exp(b)) - start).max()
    assert abs(top - np.tanh(b/4)) < 1e-5 and np.tanh(b/4) < b/4
```

=== read | logit-interpreting-coefficients-02 | Learn more, and the odds ratio grows
skills: logit.odds-ratios
minutes: 11
level: advanced

A drug is tried on 400 people. A coin decides who gets it. In both arms half of the people have a severe form of the illness and half a mild one.

| Recovered, of 100 | without the drug | with it | odds ratio |
|---|---|---|---|
| severe form | 20 | 50 | 4.00 |
| mild form | 50 | 80 | 4.00 |
| everybody | 35 | 65 | 3.45 |

In each group the odds ratio is 4. Throw the groups together, and it is 3.45.

Nothing is wrong with the trial. The groups are equally large in both arms, so nothing is mixed up. The drug helps 30 of 100 people, in every row. Still the odds ratio of everybody is not the average of 4 and 4.

In a straight line, a regressor that has nothing to do with the treatment is harmless. Put it in or leave it out: the slope of the treatment stays where it is. For a logit, no regressor that matters is harmless.

::: statement Odds ratios do not average
Let the log-odds of a yes be $t + \beta d + w$, where the trait $w$ has the same law in both arms. Write $P(t)$ for the average chance over people at level $t$, and $V(t)$ for the variance of their chances. Then the log-odds of the average chance rise with $t$ at the rate

$$ {#eq:shrink}
\frac{d}{dt}\,\log\frac{P}{1-P} \;=\; 1 - \frac{V(t)}{P(1-P)} .
$$

1. So the odds ratio that ignores $w$ lies closer to 1 than $e^\beta$. Its logarithm loses the share of the yes-or-no variance that $w$ explains, averaged on the way from $t$ to $t+\beta$.
2. The average gain $P(t+\beta) - P(t)$ is the same, whether $w$ is seen or not.
:::

In the table the form of the illness explains about a tenth of the variance. The logarithm of the odds ratio falls by as much, from 1.39 to 1.24.

::: proof One derivative
The curve $\Lambda$ has the slope $\Lambda(1-\Lambda) = \Lambda - \Lambda^2$. So $P' = \E[\Lambda] - \E[\Lambda^2] = P - (P^2 + V) = P(1-P) - V$. The log-odds of $P$ have the derivative $P'/[P(1-P)]$, which is [eq:shrink].

$V$ is above zero if people differ, and below $P(1-P)$ as long as nobody's chance is 0 or 1. So the rate lies between 0 and 1. Add it up from $t$ to $t+\beta$: the result has the sign of $\beta$ and is smaller in size.

For the second part, the average of the single gains is the gain of the average.
:::

::: aside The probit's version
If $w$ is normal with variance $\sigma_w^2$, ignoring it divides the probit's coefficient by exactly $\sqrt{1+\sigma_w^2}$. The hidden trait joins the hidden luck, and the sum is again normal, only wider.
:::

Gail, Wieand and Piantadosi showed in 1984 that such estimates are off even in randomised experiments [@gail1984]. Greenland, Robins and Pearl told this trouble apart from confounding, for which it is easily taken [@greenland1999].

Which odds ratio is the true one? Both. Four is for a patient whose form of the illness you know. For a patient about whom you know nothing it is 3.45. **Learn more about your patients, and the same drug gets a larger odds ratio.**

This has reached the regulators. The FDA approves drugs in America, and in May 2023 it put a table like the one above into its advice to makers. The odds ratio is 8.0 in both halves of a population and 4.8 in the whole. A trial should say beforehand which of the two it is after [@fda2023].

::: pitfall Three sentences to distrust
- "The odds ratio rose from 2.0 to 2.6 when age was added, so age was a confounder." In an experiment it cannot be one, and the odds ratio rises all the same.
- "The odds ratio is larger for women, so women gain more." Perhaps the regressors explain more about women. Allison showed how comparing groups misleads here [@allison1999].
- "The new study found a larger odds ratio than the old one." With other regressors it would find another one for the very same drug [@mood2010]. Norton and Dowd put it bluntly: there is no single odds ratio [@norton2018].
:::

::: practice What stays put
Report points. And put such regressors in all the same. In a simulated trial with 20,000 people the true odds ratio was 4 for everybody. A logit without a strong trait said 2.3, with it 4.0. The average gain was 20.4 points without the trait and 20.7 with it, and its standard error fell from 0.69 to 0.54.

The FDA's advice lists the same steps as one reliable method, by the name of g-computation: fit a logit, switch everybody on and off, average. In a large experiment this average is right even when the curve is wrong. A logit with a constant and a treatment gets the number of yeses right in each arm, as [the lesson on fitting](/lab/logit-probit/#logit-the-model-02) shows. And each arm is a random sample of everybody.
:::

The average gain has a limit of its own. It is an average over your people. A town with other people has another average, even if every single odds ratio is the same there. So give the gain for each group that a reader might come from.

```python check
import numpy as np
import statsmodels.api as sm
from scipy.special import expit, logit
from scipy.stats import norm
def OR(a, b):
    return b/(1 - b)/(a/(1 - a))
# the table in the FDA's advice
assert round(OR(0.04, 0.25), 1) == 8.0 == round(OR(0.333, 0.80), 1)
assert abs(OR(0.187, 0.525) - 4.8) < 0.05
assert np.isclose(OR(0.2, 0.5), 4) and np.isclose(OR(0.5, 0.8), 4)
assert round(OR(0.35, 0.65), 2) == 3.45
assert (round(np.log(4), 2), round(np.log(OR(0.35, 0.65)), 2)) == (1.39, 1.24)
w = logit(np.array([0.2, 0.5]))
def level(t):
    return logit(expit(w + t).mean())
for t in np.linspace(-3, 3, 13):
    p = expit(w + t)
    rate = (level(t + 1e-5) - level(t - 1e-5))/2e-5
    assert abs(rate - 1 + p.var()/(p.mean()*(1 - p.mean()))) < 1e-6
for t in (0, np.log(2), np.log(4)):
    p = expit(w + t)
    assert 0.09 < p.var()/(p.mean()*(1 - p.mean())) < 0.12
# the probit, with a trait of variance 2.25
grid = norm.ppf((np.arange(100000) + 0.5)/100000)
def flat(t):
    return norm.ppf(norm.cdf(t + 1.5*grid).mean())
assert abs((flat(1) - flat(0)) - 1/np.sqrt(1 + 1.5**2)) < 1e-4
# the simulated trial
rng = np.random.default_rng(13)
n = 20000
d, trait = rng.integers(0, 2, n), rng.normal(size=n)
y = 1.0*(rng.uniform(size=n) < expit(-0.5 + np.log(4)*d + 2*trait))
out = []
for cols in ([d], [d, trait]):
    fit = sm.Logit(y, sm.add_constant(np.column_stack(cols))).fit(disp=0)
    gain = fit.get_margeff(dummy=True)
    out += [round(np.exp(fit.params[1]), 1), round(100*gain.margeff[0], 1),
            round(100*gain.margeff_se[0], 2)]
assert out == [2.3, 20.4, 0.69, 4.0, 20.7, 0.54], out
# right on average with a wrong curve: a trait that acts through its square
n = 200000
d, trait = rng.integers(0, 2, n), rng.normal(size=n)
chance = expit(-2 + np.array([0, 1]) + 0.8*trait[:, None]**2)
y = 1.0*(rng.uniform(size=n) < chance[np.arange(n), d])
X = np.column_stack([np.ones(n), d, trait])
fit = sm.Logit(y, X).fit(disp=0)
p = fit.predict()
assert np.allclose([p[d == k].mean() for k in (0, 1)],
                   [y[d == k].mean() for k in (0, 1)])
on, off = (fit.predict(np.column_stack([np.ones(n), k*np.ones(n), trait]))
           for k in (1, 0))
truth = (chance[:, 1] - chance[:, 0]).mean()
assert abs((on - off).mean() - truth) < 0.006, (on - off).mean() - truth
assert abs(fit.params[1] - 1) > 0.05
```

=== code | logit-interpreting-coefficients-03 | One odds ratio, 32 students
skills: logit.marginal-effects, logit.odds-ratios
minutes: 12
level: applied

Back to the students. The code fits the logit with the new teaching alone, then with earlier grades (`GPA`) and a test score (`TUCE`) as well. For each fit it switches the new way on and off for every student.

The odds ratio will rise from 6.7 to 10.8. Guess what happens to the average gain in points. And guess who gains most: the weak, the middling or the strong.

```python
import numpy as np
import matplotlib.pyplot as plt
import statsmodels.api as sm

d = sm.datasets.spector.load_pandas().data
y = d["GRADE"]  # 1: the grade improved

def switch(columns, model):
    X = sm.add_constant(d[columns])
    fit = model(y, X).fit(disp=0)
    before = 100*fit.predict(X.assign(PSI=0.0))
    after = 100*fit.predict(X.assign(PSI=1.0))
    return fit, before, after - before

alone, _, points = switch(["PSI"], sm.Logit)
print(f"teaching alone:   odds ratio {np.exp(alone.params['PSI']):5.1f}, "
      f"average gain {points.mean():.1f} points")

_, _, points = switch(["PSI", "GPA", "TUCE"], sm.Probit)
print(f"probit with all:                     "
      f"average gain {points.mean():.1f} points")

fit, before, points = switch(["PSI", "GPA", "TUCE"], sm.Logit)
ratio = np.exp(fit.params["PSI"])
print(f"logit with all:   odds ratio {ratio:5.1f}, "
      f"average gain {points.mean():.1f} points")

low, high = np.exp(fit.conf_int().loc["PSI"])
# the same average as above, with its standard error
gain = fit.get_margeff(dummy=True)
g, se = 100*gain.margeff[0], 100*gain.margeff_se[0]
print(f"\n95 % interval of the odds ratio: {low:.1f} to {high:.0f}")
print(f"95 % interval of the gain: {g - 1.96*se:.0f} to "
      f"{g + 1.96*se:.0f} points")
print(f"smallest and largest gain: {points.min():.0f} and "
      f"{points.max():.0f} points")

p = np.linspace(0, 1, 200)
plt.figure(figsize=(6, 3.7))
plt.plot(100*p, 100*(ratio*p/(1 - p + ratio*p) - p), color="C1")
plt.scatter(before, points, color="C0", s=22, zorder=3)
plt.axhline(points.mean(), color="C3", ls=":")
plt.xlabel("chance to improve under the old way, %")
plt.ylabel("points gained by the new way")
```

The odds ratio grew by more than half, and the average gain shrank a little, from 40 points to 36. The students who were taught the new way happened to have slightly better grades and test scores before, and the whole drop comes from that.

One odds ratio makes 32 gains, from 6 points to 53. The weakest gain little, because ten times almost nothing is still little. The strongest student gains 27, with a chance of 69 % to begin with. Those who gain most start near one in five.

The probit's coefficient is 1.43 against the logit's 2.38. In points they say 37 and 36.

Look at the intervals too. From 32 students the odds ratio gets an interval from 1.3 to 87, and the gain one from 8 to 64 points. The second is as vague as the first, but a reader can see how vague it is.

```python check
import warnings
warnings.filterwarnings("ignore")
assert round(np.exp(alone.params["PSI"]), 1) == 6.7
assert round(switch(["PSI"], sm.Logit)[2].mean(), 1) == 40.5
assert round(ratio, 1) == 10.8 and round(points.mean()) == 36
assert (round(points.min()), round(points.max())) == (6, 53)
assert round(points[before.idxmax()]) == 27, points[before.idxmax()]
assert abs(before[points.idxmax()] - 20) < 1
pro = switch(["PSI", "GPA", "TUCE"], sm.Probit)
assert round(pro[2].mean()) == 37 and round(pro[0].params["PSI"], 2) == 1.43
assert round(fit.params["PSI"], 2) == 2.38
assert (round(low, 1), round(high)) == (1.3, 87)
assert (round(g - 1.96*se), round(g + 1.96*se)) == (8, 64)
assert np.isclose(g, points.mean())
m = d.groupby("PSI")[["GPA", "TUCE"]].mean()
assert (m.loc[1] > m.loc[0]).all()
assert round(before.max()) == 69
# in each arm the fitted chances add up to the yeses there, so that
# the drop is the difference between the students of the two arms
arm = d["PSI"] == 1
assert np.isclose((before + points)[arm].mean(), 800/14)
assert np.isclose(before[~arm].mean(), 300/18)
```

=== interactive | logit-interpreting-coefficients-04 | Where does an odds ratio of 4 do most?
skills: logit.marginal-effects
minutes: 7
level: applied
param: ratio | Odds ratio | 1 to 12 by 0.5 | 4
param: base | Chance before, in % | 1 to 99 by 1 | 5

The curve turns every chance before into a chance after. The arrow is one person's way up from the diagonal, where nothing changes.

At an odds ratio of 4, from which chance is the way up longest? Say a number. Then move the slider until you have found it.

```python
import numpy as np
import matplotlib.pyplot as plt

ratio, base = {{ratio}}, {{base}}

def after(p):
    return 100*ratio*p/(100 - p + ratio*p)

points = after(base) - base
print(f"from {base:.0f} % to {after(base):.0f} %: {points:.0f} points, "
      f"{after(base)/base:.2f} times as likely")
if points > 0:
    print(f"one more yes for every {100/points:.0f} people")
top = 100/(1 + np.sqrt(ratio))
print(f"no one gains more than {after(top) - top:.0f} points")

p = np.linspace(0, 100, 300)
plt.figure(figsize=(6, 3.9))
plt.plot(p, p, color="C3", ls=":")
plt.plot(p, after(p), color="C1")
plt.annotate("", xy=(base, after(base)), xytext=(base, base),
             arrowprops=dict(arrowstyle="->", color="C2", lw=2))
plt.scatter([base], [after(base)], color="C2", zorder=3)
plt.xlim(0, 100)
plt.ylim(0, 102)
plt.xlabel("chance before, %")
plt.ylabel("chance after, %")
```

It is one third, which becomes two thirds. The longest way always crosses one half, and lies evenly on both sides of it. At the two ends an odds ratio of 4 moves almost nobody. The left end is also the only place where "four times as likely" is nearly true.

=== quiz | logit-interpreting-coefficients-05 | A headline about sleep
skills: logit.odds-ratios
minutes: 4
level: applied

"Shift workers three times as likely to sleep badly." The study behind it reports an odds ratio of 3. Of the day workers 40 % sleep badly. What should the headline have said?

- [ ] Nothing else: three times is what the study found. :: Three times 40 % would be 120 %. The three belongs to the odds.
- [x] Two in three shift workers sleep badly, against two in five. :: 3 × 0.40/(0.60 + 3 × 0.40) is 67 %, which is 1.7 times 40 %.
- [ ] Shift workers are 3 % more likely to sleep badly. :: An odds ratio of 3 is a large difference. Three per cent more would be 1.03.
- [ ] That cannot be said without the raw data. :: One base chance is enough to turn an odds ratio into a chance.
hint: The odds of a day worker are 40 to 60. Multiply, and turn back into a chance.
explain: 40 to 60 becomes 120 to 60, two to one. Two chances side by side need no footnote.

=== quiz | logit-interpreting-coefficients-06 | Age enters the model
skills: logit.odds-ratios
minutes: 4
level: advanced

In a large experiment a coin decided who got a drug. The odds ratio of the drug is 2.0. With age in the logit it is 2.6. What do you conclude about the drug?

- [ ] Age had hidden part of its effect, so 2.6 is the true odds ratio. :: Add a second trait, and it grows again. There is no last one.
- [ ] Age was mixed up with the treatment, so the coin failed. :: The coin does not have to fail for this. It happens with perfect balance.
- [ ] The drug works better for older people. :: That would take a product of drug and age in the model.
- [x] Nothing new. Age explains who recovers, and that alone moves an odds ratio. :: Both numbers are right, each for its own question. Compare the average gains instead.
hint: Think of the table with the two forms of the illness.
explain: The more a model knows about people, the farther from 1 its odds ratios lie. The average gain in points should hardly have moved. If it did, look for imbalance.

=== numeric | logit-interpreting-coefficients-07 | From an odds ratio to patients
skills: logit.odds-ratios
minutes: 4
level: applied

Without a drug 30 of 100 patients recover. The odds ratio of the drug is 3.5. How many of 100 recover with it?

answer: 60
tol: 0.5
hint: The odds without the drug are 30 to 70. Multiply the first number by 3.5.
explain: 105 to 70 is 3 to 2, which is 60 of 100. That is twice as many, although the odds are 3.5 times as large.

```python check
answer = 100*3.5*0.3/(0.7 + 3.5*0.3)
```

=== numeric | logit-interpreting-coefficients-08 | The most it can do
skills: logit.marginal-effects
minutes: 4
level: applied

A paper prints a logit coefficient of 0.80 for having a mentor, yes or no. It prints no chances. By how many percentage points can a mentor raise anybody's chance, at the very most?

answer: 19.7
tol: 0.4
unit: points
hint: A quarter of the coefficient is a ceiling that is almost touched.
explain: A quarter of 0.80 gives 20 points. The exact ceiling is tanh(0.80/4) = 19.7, for somebody who goes from 40 to 60 %. For everybody else it is less, and near 0 or 100 % almost nothing.

```python check
import numpy as np
answer = 100*np.tanh(0.80/4)
low = 1/(1 + np.exp(0.40))
assert (round(100*low), round(100*(1 - low))) == (40, 60)
```

=== multi | logit-interpreting-coefficients-09 | What may be compared
skills: logit.marginal-effects, logit.odds-ratios
minutes: 5
level: advanced

Which of these comparisons are sound? Choose every one that is.

- [x] The average gains of two logits for the same people, one with more regressors :: They answer the same question. In an experiment they should agree up to noise.
- [ ] The odds ratios of the same two logits, to measure confounding :: They would differ in a perfect experiment too, where nothing confounds.
- [x] The chances that a logit and a probit fit to the same people :: They are in the same unit, and usually within a few points of each other.
- [ ] The coefficients of a logit and a probit, to see who finds more :: The logit's unit is smaller, so its numbers come out about 1.7 times as large.
hint: When do both numbers have the same unit and speak about the same people?
explain: Chances and points have a unit that a reader knows. Coefficients and odds ratios carry the unit of the hidden luck, which depends on the model and on what it holds fixed.
