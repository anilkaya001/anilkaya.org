---
course: foundations
module: probability
title: 1 · Probability and expectation
summary: A probability is a share of a whole. Say which whole, and half of the paradoxes disappear.
---

=== read | foundations-probability-guide | Ninety-nine per cent right, and usually wrong
skills: foundations.probability-models, foundations.expectation-variance
minutes: 13
level: core
figure: foundations/many

A test for a disease is right 99 times in 100, for the ill and for the well. One person in 1,000 has the disease. Your test says yes. How likely is it that you are ill?

Many people say 99 %. Do not calculate yet. Count. Take 100,000 people and send all of them through the test.

| | Test says yes | Test says no | Together |
|---|---|---|---|
| Ill | 99 | 1 | 100 |
| Well | 999 | 98,901 | 99,900 |
| Together | 1,098 | 98,902 | 100,000 |

Of the 1,098 people who hear yes, 99 are ill. That is 9 %.

The test is not bad. The well are so many that one in a hundred of them outnumbers all of the ill.

## A share of which whole?

Look at the 99 people in the corner of the table. They are 99 % of the ill. They are 9 % of those who hear yes. The same people, two shares, two wholes. A probability is a share, and the words behind the bar in $\P(A \mid B)$ name the whole.

::: statement Probability, condition, Bayes' rule
A **probability model** lists everything that can happen and gives each item a weight. No weight is negative, and together they are 1. The probability of an event $A$ is the sum of the weights inside it.

If $B$ has a positive probability, the **conditional probability** of $A$ given $B$ is the share of $B$ that also lies in $A$:

$$
\P(A \mid B) = \frac{\P(A \text{ and } B)}{\P(B)}.
$$

Let $\P(A)$ lie strictly between 0 and 1. Turned round, the share is **Bayes' rule**:

$$ {#eq:bayes}
\P(A \mid B) = \frac{\P(B \mid A)\,\P(A)}{\P(B \mid A)\,\P(A) + \P(B \mid \text{not } A)\,\P(\text{not } A)} .
$$

$A$ and $B$ are **independent** if $\P(A \mid B) = \P(A)$: knowing $B$ changes nothing.
:::

::: proof The same corner, counted twice
The weight of "$A$ and $B$" is a share of $B$ and also a share of $A$: $\P(A \mid B)\,\P(B) = \P(B \mid A)\,\P(A)$. Divide by $\P(B)$. The whole of $B$ is made of the part inside $A$ and the part outside: $\P(B) = \P(B \mid A)\,\P(A) + \P(B \mid \text{not } A)\,\P(\text{not } A)$. Put it below the line and you have [eq:bayes].
:::

::: example A second test
Before the test the odds were 1 ill to 999 well. A yes is 99 times as common among the ill as among the well. Multiply: 99 to 999, about 1 to 10. A second test, independent of the first among the ill and among the well, multiplies by 99 again: 9.8 to 1, or 91 %. One yes was a hint. Two independent ones make a case.
:::

Gigerenzer and Hoffrage gave such puzzles to people without training. When the puzzles spoke of people and not of percentages, up to half of the answers followed Bayes' rule [@gigerenzer1995]. The table is not a crutch. It is the model.

## A number that chance picks

A **random variable** is a number that depends on what happens: the visits to a doctor in a year, the gain on a contract. Its **distribution**, or law, lists its values with their weights. Two summaries carry most of econometrics.

::: statement Expectation and variance
Let $x$ take the value $v$ with weight $p(v)$. If the sums exist, then

$$
\E[x] = \sum_v v\,p(v), \qquad \Var(x) = \E\big[(x - \E[x])^2\big].
$$

For two variables $x$ and $y$ and fixed numbers $a$ and $b$, with $\Cov(x, y) = \E[(x - \E[x])(y - \E[y])]$,

$$ {#eq:sum}
\begin{aligned}
\E[ax + by] &= a\,\E[x] + b\,\E[y],\\
\Var(ax + by) &= a^2\Var(x) + b^2\Var(y)\\
&\quad + 2ab\,\Cov(x, y).
\end{aligned}
$$

The first line holds however $x$ and $y$ depend on each other. If they are independent, the covariance is zero. The root of the variance is the **standard deviation**, in the units of $x$. (For a variable with a density, integrals replace the sums.)
:::

::: proof Two lines of adding
List all pairs of values with their weights. The sum of $(ax + by)$ times weight splits into $a$ times the sum of $x$ and $b$ times the sum of $y$. That is the first line.

For the second, take the means out, square $a(x - \E[x]) + b(y - \E[y])$, and take expectations term by term. The two squares give the variances and the mixed term gives $2ab\,\Cov(x,y)$. If $x$ and $y$ are independent, the weight of a pair is the product of two weights. The mixed sum is then a product of two sums that are zero.
:::

::: pitfall Usually is not on average
A rule that gains 1 on six days of ten and loses 2 on the other four wins usually. On average it loses 0.2 a day. The expectation is what many repetitions add up to. It need not be a likely value, or a possible one.
:::

## A mean has a whole, too

In the 1970s an American experiment gave some families free care and let the others pay a share of each bill [@arondine2013]. In a year with free care people saw a doctor 3.555 times on average, in the other years 2.506 times. Free care makes up 33.8 % of the years. Weigh the two means with these shares: $0.338 \times 3.555 + 0.662 \times 2.506 = 2.86$. That is the mean of all years.

::: statement Conditional expectation
The **conditional expectation** $\E[y \mid x]$ is the mean of $y$ among the cases that share the value $x$. If $\E[y]$ exists, these means average back to it. If $\Var(y)$ exists, the variance has two parts:

$$ {#eq:split}
\begin{aligned}
\E[y] &= \E\big[\E[y \mid x]\big],\\
\Var(y) &= \Var\big(\E[y \mid x]\big) + \E\big[\Var(y \mid x)\big].
\end{aligned}
$$
:::

::: proof Add up group by group
The total of a group is its weight times its mean, and all totals together are the total of $y$. That is the first line. For the second, write $y - \E[y]$ as $(y - \E[y \mid x]) + (\E[y \mid x] - \E[y])$. Within a group the second piece is one fixed number and the first averages to zero, so their product averages to zero. The two squares are the two parts.
:::

For the doctor visits the first part of the variance, between the plans, is 1 % of the whole. **An effect can be real and large, and still say almost nothing about one person.**

::: practice Four habits
1. Draw the table of counts before you touch a formula.
2. After every percentage and every mean, ask: of whom?
3. Check that the weights add to 1, and that nothing that can happen is missing from the list.
4. Before you add two variances, ask what the two have in common.
:::

In [module 6](/lab/statistical-foundations-simulation-asymptotics/#foundations-testing-true) hypotheses stand in the place of patients, and the share of false discoveries comes from this very table.

```python check
ill, well = 100, 99900
yes = .99*ill + .01*well
assert round(.99*ill) == 99 and round(.01*well) == 999 and round(yes) == 1098
assert abs(99/1098 - .09) < .001
odds = 1/999*99*99
assert abs(odds - 9.8) < .05 and abs(odds/(1 + odds) - .91) < .005
assert abs(.6*1 - .4*2 + .2) < 1e-12
import numpy as np
import statsmodels.api as sm
d = sm.datasets.randhie.load_pandas().data
y, free = d["mdvis"].to_numpy(float), ((d["lncoins"] == 0) & (d["idp"] == 0)).to_numpy()
p, m1, m0 = free.mean(), y[free].mean(), y[~free].mean()
assert round(p, 3) == .338 and round(m1, 3) == 3.555 and round(m0, 3) == 2.506 and np.isclose(p*m1 + (1 - p)*m0, y.mean())
between, inside = p*(1 - p)*(m1 - m0)**2, p*y[free].var() + (1 - p)*y[~free].var()
assert np.isclose(between + inside, y.var()) and abs(between/y.var() - .012) < .0005
assert abs(.338*3.555 + .662*2.506 - 2.86) < .001
```

=== interactive | foundations-probability-lab | Where do you draw the line?
skills: foundations.probability-models
minutes: 6
level: core
param: ill | People who are ill, in % | 1 to 50 by 1 | 5
param: gap | How far the test pulls the two groups apart | 0 to 5 by 0.5 | 2.5
param: cut | The test says yes above | −1 to 5 by 0.25 | 2

A blood test gives a number. The well scatter around 0, the ill around a higher value. Somebody has to draw a line and call everything above it a yes.

Each hill is as high as its share of the people. Before you move the line to the right, make two predictions. How many of the ill will you still find, and how far can you trust a yes?

```python
import numpy as np
import matplotlib.pyplot as plt
from scipy.stats import norm

ill, gap, cut = {{ill}}/100, {{gap}}, {{cut}}
score = np.linspace(-4, 9, 521)
well_hill = (1 - ill)*norm.pdf(score)
ill_hill = ill*norm.pdf(score - gap)

plt.figure(figsize=(6, 3.7))
for hill, name, color in [(well_hill, "well", "C0"),
                          (ill_hill, "ill", "C1")]:
    plt.plot(score, hill, color=color, label=name)
    plt.fill_between(score, hill, where=score >= cut,
                     color=color, alpha=.5)
plt.axvline(cut, color="C3", ls="--", label="your line")
plt.legend()
plt.ylim(0, max(well_hill.max(), ill_hill.max())*1.08)
plt.yticks([])
plt.xlabel("result of the blood test")

found = norm.sf(cut - gap)  # share of the ill who hear yes
alarm = norm.sf(cut)        # share of the well who hear yes
yes = ill*found + (1 - ill)*alarm
print(f"it finds {found:.0%} of the ill and alarms {alarm:.1%} of the well")
print(f"of those who hear yes, {ill*found/yes:.0%} are ill")
```

Bayes' rule is the comparison of the two coloured areas to the right of your line. Move the line right: a yes can be trusted more, and more of the ill go home with a no. No position gives you both. Only a better test does, one that pulls the hills apart.

Now make the disease rare. The test has not changed at all, and a yes means less and less.

=== code | foundations-probability-worked | A plan that gains on two customers in three
skills: foundations.expectation-variance
minutes: 9
level: core

An insurer sells a plan that pays for every visit to a doctor. It costs 100 a year, and a visit costs the insurer 40. So it gains on everybody who goes at most twice.

How often is that? The experiment of the first lesson was run by the RAND Corporation [@arondine2013], and the lab's copy of it holds 20,190 years of visits. Count, and then decide whether you would buy shares in the insurer.

```python
import numpy as np
import matplotlib.pyplot as plt
import statsmodels.api as sm

d = sm.datasets.randhie.load_pandas().data
visits = d["mdvis"].to_numpy()

# the distribution: every value with its weight
value, count = np.unique(visits, return_counts=True)
weight = count/count.sum()
gain = 100 - 40*value

expected = np.sum(gain*weight)
spread = np.sqrt(np.sum((gain - expected)**2*weight))
print(f"weights add up to    {weight.sum():.3f}")
print(f"gains on             {weight[gain > 0].sum():.0%} of the customers")
print(f"expected gain        {expected:.1f} a customer")
print(f"standard deviation   {spread:.0f}")
print(f"price to break even  {40*np.sum(value*weight):.1f}")

plt.figure(figsize=(6, 3.7))
plt.bar(gain, weight, width=34, color="C0")
plt.axvline(0, color="C3", ls=":")
plt.axvline(expected, color="C1")
plt.text(expected - 25, .31, "expected gain", color="C1", ha="right")
plt.xlim(-900, 160)
plt.xlabel("gain on one customer in a year")
plt.ylabel("share of customers")
```

It gains on 64 % of its customers and loses 14 on the average one. The gains are frequent and never above 100. The losses come less often and reach 2,980, for the customer who went 77 times.

"Usually" and "on average" are different questions, and only the second pays the bills. Insurers, lenders and sellers of options live between the two.

```python check
assert abs(weight[gain > 0].sum() - .64) < .001 and abs(expected + 14.4) < .05
assert gain.min() == -2980 and gain.max() == 100
```

=== codechallenge | foundations-probability-challenge | Should this payment be stopped?
skills: foundations.probability-models, foundations.expectation-variance
minutes: 11
level: core

A bank sorts payments into three kinds: ordinary, unusual and stolen. A filter flags some of each kind. You know the share of each kind and the share of it that is flagged.

Compute `flag`, the share of all payments that is flagged, and `given`, the probabilities of the three kinds for a flagged payment. A stolen payment that passes costs 400. Stopping an honest one costs 5. Compute the expected cost of a flagged payment if it is let through, `let`, and if it is stopped, `stop`.

```python starter
import numpy as np

kinds = ["ordinary", "unusual", "stolen"]
share = np.array([.900, .098, .002])   # of all payments
flagged = np.array([.01, .20, .90])    # of each kind

flag = ...
given = ...
let = ...
stop = ...
```

```python tests
assert np.isclose(flag, .0304), "flag: add share times flagged"
assert np.shape(given) == (3,), "given: one probability for each kind"
assert np.isclose(np.sum(given), 1), "given a flag, the three add up to 1"
assert np.allclose(given, [.0090/.0304, .0196/.0304, .0018/.0304])
assert np.isclose(let, 400*.0018/.0304), "let: 400 if it was stolen"
assert np.isclose(stop, 5*(1 - .0018/.0304)), "stop: 5 if it was honest"
print(f"{given[2]:.0%} of the flagged payments are stolen.")
print(f"Letting one through costs {let:.1f}, stopping it {stop:.1f}.")
```

```python solution
import numpy as np

kinds = ["ordinary", "unusual", "stolen"]
share = np.array([.900, .098, .002])
flagged = np.array([.01, .20, .90])

flag = np.sum(share*flagged)
given = share*flagged/flag
let = 400*given[2]
stop = 5*(1 - given[2])
```

hint: Of all payments, `share*flagged` are of a kind and flagged. Add the three.
hint: `given` is each of the three parts over their sum.
hint: An expected cost is the cost times the probability of having to pay it.
success: The flag is wrong 94 times in 100, and you should stop the payment all the same. A probability is not yet a decision.

=== case | foundations-probability-case | Sixty-one per cent winners
skills: foundations.expectation-variance
minutes: 6
level: core

A manager shows you a trading rule. "It makes money on 61 % of all days. I have ten years of data." On the last page of the file you find this table.

| | Share of days | Average result |
|---|---|---|
| Days with a gain | 61 % | +0.42 % |
| Days with a loss | 39 % | −0.71 % |

The manager goes on: "And I halve the standard deviation by splitting the money between this rule and a second one that is just as good. Their daily results have a correlation of 0.9."

step: What do you work out first?
- [ ] Whether 61 % is significantly more than one half :: With ten years of days it surely is. It answers how often the rule wins, not what it earns.
- [x] What an average day earns, wins and losses together :: 0.61 × 0.42 − 0.39 × 0.71 = −0.02 %. Two shares and two averages are all it takes, and the rule loses money.
- [ ] The variance of the daily results :: It matters later. First find out whether there is anything worth the risk.
explain: The share of winning days says nothing without the size of wins and losses. Here the losses are rarer and larger, and they win.

step: How much of the standard deviation goes when the money is split between the two rules?
- [ ] Half of it, as the manager says :: For that the two would have to move against each other, with a correlation of −0.5.
- [ ] About 30 % of it :: That is what splitting gives when the two are independent.
- [x] About 2.5 % of it :: The variance of the half-and-half mix is (1 + 0.9)/2 = 0.95 of one rule's, and the root of 0.95 is 0.975.
explain: The covariance decides. Two rules that win and lose on the same days are one rule with two names.

```python check
assert abs(.61*.42 - .39*.71 + .02) < .002
sd = lambda r: ((1 + r)/2)**.5
assert abs(sd(.9) - .975) < .0005 and abs(sd(0) - .707) < .001 and abs(sd(-.5) - .5) < 1e-12
```

=== match | foundations-probability-match | Six numbers without their labels
skills: foundations.expectation-variance, foundations.probability-models
minutes: 6
level: core

Here are the 20,190 years of doctor visits again. Six numbers describe them, and the labels are lost. You need no calculation, only what you have seen: many small years and a few very large ones.

What must be put aside for each year to pay for all visits? => 2.86 visits
What do half of the years stay at or below? => 1 visit
How far do the years lie from their mean, squared, averaged and rooted? => 4.5 visits
What do 99 years in 100 stay at or below? => 21 visits
How likely is a year without a visit? => 31 %
How likely is a year without a visit, for people in poor health? => 23 %

```python check
import numpy as np
import statsmodels.api as sm
d = sm.datasets.randhie.load_pandas().data
y = d["mdvis"].to_numpy(float)
assert abs(y.mean() - 2.86) < .005 and np.median(y) == 1 and abs(y.std() - 4.5) < .01
assert np.quantile(y, .99) == 21 and abs((y == 0).mean() - .31) < .005
assert abs((y[d["hlthp"] == 1] == 0).mean() - .23) < .005
```
