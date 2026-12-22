---
course: logit
module: logit-fit-and-classification
title: 4 · What a verdict forgets
summary: A model can be right 96 times in 100 and be worth nothing. What accuracy, precision and the ROC curve see, and what each of them forgets.
---

=== read | logit-fit-and-classification-01 | Right 96 times in 100, and useless
skills: logit.classification
minutes: 10
level: applied
figure: logit/outcomes

Which members of a health plan will see a doctor ten times or more within a year? A logit learns it from 10,095 member-years of the RAND health experiment: the price of care, the health, the chronic diseases. Then it judges 10,095 new ones. It is right in 95.7 % of them.

A stone that always says "no" is right in 95.8 %.

| New member-years | it said yes | it said no |
|---|---|---|
| ten visits or more | 5 | 416 |
| fewer than ten | 14 | 9,660 |

Only 421 of the 10,095 went ten times. The logit says yes where it sees a chance above one half, and that happened 19 times. It found 5 of the 421. Accuracy pays one point for every right "no", and 9,674 of those lie there for the taking.

Where half of the cases are yeses, a stone earns less. In the picture beside this lesson 70 of 140 students passed. The best cut in their hours of study is right about 120 of them, and a stone about 70.

One number cannot describe four cells. Three can.

::: statement Found, false alarms, precision
Let $\pi$ be the share of yeses among all cases. A rule calls some cases and leaves the others.

- **Found** is the share of the yeses that it calls, $f$. Other names: recall, sensitivity.
- **False alarms** is the share of the noes that it calls, $a$, also called the false positive rate. One minus $a$ is the specificity.
- **Precision** is the share of yeses among the called.

The first two belong to the rule. The third needs to know how common a yes is:

$$ {#eq:precision}
\text{precision} = \frac{\pi f}{\pi f + (1-\pi)\,a}.
$$
:::

::: proof Count heads
Of $n$ cases $\pi n$ are yeses, and $\pi n f$ of them are called. Of the $(1-\pi)n$ noes $(1-\pi)n a$ are called. Divide the first by the sum. This is Bayes' rule, told with people.
:::

::: example One test, three towns
A test finds 90 % of the ill and alarms 5 % of the healthy.

| Of 100 people, ill | 50 | 10 | 1 |
|---|---|---|---|
| Of 100 people called, ill | 95 | 67 | 15 |

The test is the same in every column. The people are not. **A precision measured in a hospital does not travel to a school.**
:::

::: aside One rule, two groups
A score is used on two groups of people, and a yes is commoner in the second. Suppose the rule has the same precision $v$ in both, and finds the same share $f$. Solve [eq:precision] for the false alarms:

$$
a = \frac{\pi}{1-\pi}\cdot\frac{1-v}{v}\cdot f.
$$

With $v = 0.6$ and $f = 0.7$ this is 12 % where yeses are a fifth, and 31 % where they are two fifths. So no rule can have the same precision, find equally much and raise equally many false alarms in both groups. The exceptions are perfect rules and groups with the same share. Chouldechova showed this for scores that predict reoffending [@chouldechova2017]. Which of the three to give up is not a question for statistics.
:::

## What a rare yes asks for

The logit was not wrong. If ten visits are rare, hardly anybody's chance is above one half. What was wrong is the question, "yes or no?". Here are two better ones.

*Whom first?* A nurse has time to call one member in ten. Let it be those with the largest chances. Among these 1,009 are 130 of the 421 heavy users, three times as many as a draw would find. The judge was useless. The adviser is not.

*Where does the line belong?* At one half only if a missed yes costs exactly as much as a false alarm. The right line follows from the two costs, and [a lesson of its own](/lab/logit-probit/#logit-calibration-threshold) shows how.

::: pitfall Balancing the sample
Throw away noes until half of the sample are yeses, and fit again. The model now finds many more, and it looks like progress. Van den Goorbergh and co-authors tried this and its relatives. The chances came out far too high, and the ranking no better. Moving the line does the same without the damage [@goorbergh2022].
:::

::: practice Say this first
- The share of yeses, and what "always no" would score.
- The four cells in numbers of people, at the line that will be used.
- For whom the precision holds: people like these, with yeses as common as here.
:::

```python check
import numpy as np
import statsmodels.api as sm
d = sm.datasets.randhie.load_pandas().data
y = (d["mdvis"] >= 10).to_numpy()
x = d[["lncoins", "idp", "physlm", "disea", "hlthg", "hlthf", "hlthp"]]
X = sm.add_constant(x.astype(float)).to_numpy()
half = len(y)//2
fit = sm.Logit(y[:half], X[:half]).fit(disp=0)
p, y = fit.predict(X[half:]), y[half:]
assert (half, len(y), y.sum(), (~y).sum()) == (10095, 10095, 421, 9674)
c = p > 0.5
cells = [(c & y).sum(), (~c & y).sum(), (c & ~y).sum(), (~c & ~y).sum()]
assert cells == [5, 416, 14, 9660] and c.sum() == 19
assert round(100*(c == y).mean(), 1) == 95.7
assert round(100*(1 - y.mean()), 1) == 95.8
def precision(s, f=0.90, a=0.05):
    return s*f/(s*f + (1 - s)*a)
assert [round(100*precision(s)) for s in (0.5, 0.1, 0.01)] == [95, 67, 15]
alarms = [s/(1 - s)*0.4/0.6*0.7 for s in (0.2, 0.4)]
assert [round(100*a) for a in alarms] == [12, 31]
assert np.isclose(precision(0.4, 0.7, alarms[1]), 0.6)
top = np.argsort(-p, kind="stable")[:len(p)//10]
assert (len(top), y[top].sum()) == (1009, 130)
assert 2.9 < y[top].mean()/y.mean() < 3.2
```

=== read | logit-fit-and-classification-02 | Does a yes outrank a no?
skills: logit.classification
minutes: 11
level: advanced

Take one heavy user of doctors and one other member, both at random. Did the model give the heavy user the larger chance? In 67 of 100 such pairs it did. A coin would manage 50.

Now draw it. Line the new members up by their chance, the largest first, and walk down the line. Every yes takes you one step up, every no one step to the right. Scale the steps so that the walk ends at 1 and 1. The path is the **ROC curve**: at each point it shows the found against the false alarms, for one place where a line could be drawn.

::: statement The area is a chance
The area under the ROC curve is the share of all pairs of one yes and one no in which the yes has the larger number. Equal numbers count half. Tables print it as AUC.

It stays the same if all numbers go through one and the same rising function.
:::

::: proof Count the squares
Let there be $P$ yeses and $N$ noes. Each no moves the path to the right by $1/N$, at the height it has reached. That height is the number of yeses above this no, divided by $P$. So the area is the number of pairs in the right order, divided by $PN$. Cases with equal numbers are taken in one slanted step, and under a slanted step lies half of the square. A rising function changes no order.
:::

The sentence about pairs was made known by Hanley and McNeil [@hanley1982]. The one after it is a blessing and a trap. Halve every chance or square it, and the area does not move. A model that says 90 % where 20 % happens can have a splendid area. Whether its chances are true is [another question](/lab/logit-probit/#logit-calibration-idea).

## How high can it go?

Is 0.67 poor? Look at a simple town. For half of its people the chance of a yes is 4 %, for the other half 8 %. A forecaster knows exactly who is who. Nobody can know more than that. The area of this perfect forecaster is 0.59.

::: statement The truth does not score 1
Let $p_i$ be the true chances of $n$ independent cases, and let a forecaster quote exactly these. In a large sample the area is

$$ {#eq:ceiling}
\begin{aligned}
&\frac{\sum_{i\ne j} p_i(1-p_j)\, w_{ij}}{\sum_{i\ne j} p_i(1-p_j)},\\[4pt]
&w_{ij} = 1,\ \tfrac12,\ 0 \ \text{ for } p_i >,\ =,\ < p_j .
\end{aligned}
$$

It reaches 1 only if everybody's chance is 0 or 1, with one exception at the most.
:::

::: proof Which pairs come about
Case $i$ is a yes and case $j$ a no with the chance $p_i(1-p_j)$. Add over all pairs: the pairs in the right order stand above the line, all pairs below it. If two people have chances strictly between 0 and 1, the wrong order can happen too, so the ratio stays below 1. In the town, a yes comes from the second half with chance 8/12 and a no from the first with 96/188. That is 0.34 for a clear win. Half of the 0.50 for equal numbers adds 0.25.
:::

**So an area speaks as much about the people as about the model.** Take the logit's own chances for the new members as if they were true. Then its area would be 0.66, and it got 0.67. It sorts as well as it promised to. A larger area needs chances that lie farther apart, so somebody has to find new facts about the members, or use the old ones better.

The pseudo R² of [an earlier lesson](/lab/logit-probit/#logit-the-model-02) has a ceiling of its own. The forecaster who knows everything about the simple town reaches 0.016.

## What each number forgets

| Number | what it asks | what it forgets |
|---|---|---|
| Accuracy | How many verdicts were right? | that a stone may do as well |
| Found, false alarms | What happens to yeses, and to noes? | how many there are of each |
| Precision | How many of the called are yeses? | the yeses nobody called |
| F1, the harmonic mean of precision and found | Are both high? | the noes left alone, and your costs |
| Area | Does a yes outrank a no? | the size of the chances, and your line |

If yeses are rare, draw precision against the share found as well. One false alarm among a hundred noes looks small on the ROC curve, and it may be more people than all yeses together [@saito2015]. The two drawings never disagree about a clear winner: a model that is ahead everywhere on one is ahead everywhere on the other [@davis2006].

Many papers go further and judge models by the area under this second curve. McDermott and others showed in 2024 that it is no better a judge in general. It can favour gains in groups where yeses are frequent, at the cost of the others [@mcdermott2024].

::: pitfall Two areas, one winner?
Two ROC curves often cross. Then one model is better for few calls and the other for many, and the area hides it. Hand went further. Comparing areas weighs a miss against a false alarm differently for each model, and yet the costs belong to the problem [@hand2009]. If you know the two costs, compare what the models earn.
:::

::: practice What a referee asks
- The area on cases the model never saw, with an interval [from the bootstrap](/lab/statistical-foundations-simulation-asymptotics/#foundations-simulation-bootstrap-guide). Next to it the area that its own chances promise.
- Found, false alarms and precision at the line that will be used.
- How the sample was split. If a person fills several rows, split by person. Otherwise the model is tested on old acquaintances.
:::

```python check
import numpy as np
import statsmodels.api as sm
d = sm.datasets.randhie.load_pandas().data
y = (d["mdvis"] >= 10).to_numpy()
x = d[["lncoins", "idp", "physlm", "disea", "hlthg", "hlthf", "hlthp"]]
X = sm.add_constant(x.astype(float)).to_numpy()
half = len(y)//2
fit = sm.Logit(y[:half], X[:half]).fit(disp=0)
p, y = fit.predict(X[half:]), y[half:]
def area(p, y):
    no = np.sort(p[~y])
    below = np.searchsorted(no, p[y], "left")
    upto = np.searchsorted(no, p[y], "right")
    return ((below + upto)/2).mean()/len(no)
assert round(area(p, y), 2) == 0.67
assert np.isclose(area(p, y), area(p**2, y))
# the same by walking the curve
cut = np.r_[2, np.unique(p)[::-1]]
f = np.array([(p >= c)[y].mean() for c in cut])
a = np.array([(p >= c)[~y].mean() for c in cut])
assert np.isclose((np.diff(a)*(f[1:] + f[:-1])/2).sum(), area(p, y))
# if its own chances were true: the formula, and by drawing
i, n = np.unique(p, return_counts=True)
yes, no = n*i, n*(1 - i)
lower = np.cumsum(no) - no
top = (yes*(lower + no/2)).sum()/(yes.sum()*no.sum())
rng = np.random.default_rng(0)
drawn = [area(p, rng.random(len(p)) < p) for _ in range(60)]
assert round(top, 2) == 0.66 and abs(np.mean(drawn) - top) < 0.005
# the town of 4 and 8 per cent
low, high = 0.04, 0.08
win = high/(low + high)*(1 - low)/(2 - low - high)
same = (high*(1 - high) + low*(1 - low))/((low + high)*(2 - low - high))
assert (round(win, 2), round(same, 2)) == (0.34, 0.50)
assert round(win + same/2, 2) == 0.59
def surprise(p):
    return -(p*np.log(p) + (1 - p)*np.log(1 - p))
pseudo = 1 - (surprise(low) + surprise(high))/2/surprise(0.06)
assert round(pseudo, 3) == 0.016
```

=== code | logit-fit-and-classification-03 | Ten thousand members it never saw
skills: logit.classification
minutes: 12
level: applied

The code fits the logit on the first half of the health experiment and judges the second half. The file writes the years of a person one below the other. So a cut in the middle parts people from people, and only one of them has years on both sides.

It draws the line in three places, which are the three marks in the picture. Then it counts pairs for the area, and it plays the game of the last lesson, in which the model's own chances are the truth.

Guess first. If the line falls from 0.50 to 0.05, how many of 100 heavy users are found, and how many of 100 others are called?

```python
import numpy as np
import matplotlib.pyplot as plt
import statsmodels.api as sm

d = sm.datasets.randhie.load_pandas().data
y = (d["mdvis"] >= 10).to_numpy()
x = d[["lncoins", "idp", "physlm", "disea", "hlthg", "hlthf", "hlthp"]]
X = sm.add_constant(x.astype(float)).to_numpy()

half = len(y)//2
fit = sm.Logit(y[:half], X[:half]).fit(disp=0)
p, y = fit.predict(X[half:]), y[half:]  # the new members

print(f"{len(y):,} new member-years, {y.sum()} with ten visits or more")
print("\nline   called   found  false alarms  precision  accuracy")
marks = []
for line in (0.50, 0.10, 0.05):
    call = p > line
    found, alarms = call[y].mean(), call[~y].mean()
    marks.append((alarms, found, line))
    print(f"{line:.2f}  {call.sum():6,d}  {found:6.0%}  {alarms:12.0%}"
          f"  {y[call].mean():9.0%}  {(call == y).mean():8.1%}")
print(f"always no: {0:29.0%}{(~y).mean():21.1%}")

def area(p, y):
    # how often does a yes get the larger chance? equal counts half
    no = np.sort(p[~y])
    below = np.searchsorted(no, p[y], "left")
    upto = np.searchsorted(no, p[y], "right")
    return ((below + upto)/2).mean()/len(no)

rng = np.random.default_rng(0)
game = [area(p, rng.random(len(p)) < p) for _ in range(200)]
print(f"\narea on the new members: {area(p, y):.3f}")
print(f"if its chances were the truth: {np.mean(game):.3f}, "
      f"mostly {np.quantile(game, 0.025):.2f} "
      f"to {np.quantile(game, 0.975):.2f}")

cuts = np.r_[1, np.unique(p)[::-1]]
right = [(p >= c)[~y].mean() for c in cuts]
up = [(p >= c)[y].mean() for c in cuts]
plt.figure(figsize=(5.2, 4.2))
plt.plot([0, 1], [0, 1], color="C3", ls=":")
plt.plot(right, up, color="C1")
for a, f, line in marks:
    plt.scatter([a], [f], color="C2", zorder=3)
    side = -1 if f > 0.5 else 1
    plt.text(a + 0.03*side, f - 0.04*side, f"{line:.2f}", color="C2",
             ha="left" if side > 0 else "right")
plt.xlabel("false alarms: share of the noes called")
plt.ylabel("found: share of the yeses called")
```

From the first line to the last, the share found rises from 1 to 82 %. The price is that two thirds of all others are called as well. Of 100 people called, 5 are heavy users then, against 26 at the first line.

Accuracy falls all the way, from 96 to 35 %, while the model becomes more useful to somebody who hates to miss a case. The stone beats every line. That is a verdict on accuracy, not on the model.

The area is 0.672, and the model's own chances would give about 0.66. So nothing is wrong with the ranking. These seven facts tell members apart only a little.

One trouble does not show in any of this. The model expects ten visits of 7.2 % of the new members, as many as it saw among the old ones, and only 4.2 % came so often. The order of the members does not mind. Whoever uses the chances does, and [a later challenge](/lab/logit-probit/#logit-calibration-moved) repairs them.

```python check
got = [(int((p > c).sum()), round(100*(p > c)[y].mean()),
        round(100*(p > c)[~y].mean()), round(100*y[p > c].mean()),
        round(100*((p > c) == y).mean())) for c in (0.5, 0.1, 0.05)]
assert got == [(19, 1, 0, 26, 96), (1359, 36, 12, 11, 85),
               (6784, 82, 67, 5, 35)], got
assert all(((p > c) == y).mean() < (~y).mean()
           for c in np.linspace(0.02, 0.6, 59))
assert round(area(p, y), 3) == 0.672 and round(np.mean(game), 2) == 0.66
assert (round(100*p.mean(), 1), round(100*y.mean(), 1)) == (7.2, 4.2)
trait = d.drop(columns="mdvis").to_numpy()
assert (trait[half] == trait[half - 1]).all()
```

=== interactive | logit-fit-and-classification-04 | Two hills and a line
skills: logit.classification
minutes: 8
level: applied
param: line | Where the line stands | −1 to 5 by 0.1 | 1.5
param: share | Yeses among 100 people | 1 to 50 by 1 | 30

Everybody has a number. The yeses pile up around 1.5, drawn above the axis. The noes pile up around 0, drawn below it. Whoever is to the right of the line is called. The filled part above is what is found, the filled part below is false alarms.

Move the share down and watch which of the printed numbers stay. Then set the share to 2. Can you place the line so that the rule is right more often than a stone that always says no?

```python
import numpy as np
import matplotlib.pyplot as plt
from scipy.stats import norm

line, share = {{line}}, {{share}}/100
s = np.linspace(-3.5, 5.5, 500)
noes = (1 - share)*norm.pdf(s)
yeses = share*norm.pdf(s - 1.5)

found, alarms = norm.sf(line - 1.5), norm.sf(line)
called = share*found + (1 - share)*alarms
right = share*found + (1 - share)*(1 - alarms)
print(f"found {found:.1%}, false alarms {alarms:.1%}")
print(f"of 100 people called, {100*share*found/called:.0f} are yeses")
print(f"right in {right:.2%}, a stone in {max(share, 1 - share):.2%}")

plt.figure(figsize=(6, 4))
plt.plot(s, yeses, color="C1")
plt.plot(s, -noes, color="C3")
over = s >= line
plt.fill_between(s[over], yeses[over], color="C1", alpha=0.5, lw=0)
plt.fill_between(s[over], -noes[over], color="C2", alpha=0.6, lw=0)
plt.axhline(0, color="C3", lw=0.8)
plt.axvline(line, color="C0", lw=1.2)
plt.text(-3.4, 0.03, "yeses", color="C1")
plt.text(-3.4, -0.06, "noes", color="C3")
plt.yticks([])
plt.ylim(-0.42, 0.24)
plt.xlabel("the number a person gets")
```

Found and false alarms do not move with the share. Precision and accuracy do, because they count people.

At a share of 2 in 100 the best place is 3.3, where a call is made for hardly anybody. There the rule is right in 98.02 % and the stone in 98.00 %. The area of these two hills is 0.86, which most people would call a good model. So a good model may have nothing to win on accuracy.

```python check
import numpy as np
from scipy.stats import norm
t = np.arange(-10, 51)/10
s = 0.02
right = s*norm.sf(t - 1.5) + (1 - s)*norm.cdf(t)
assert round(t[right.argmax()], 1) == 3.3
assert round(100*right.max(), 2) == 98.02
assert round(norm.cdf(1.5/np.sqrt(2)), 2) == 0.86
```

=== quiz | logit-fit-and-classification-05 | A positive test
skills: logit.classification
minutes: 4
level: applied

A screening test finds 80 % of the ill and alarms 10 % of the healthy. In a town 2 of 100 people are ill. Of 100 people with a positive test, about how many are ill?

- [ ] 80 :: That is the share of the ill who test positive. The question runs the other way.
- [ ] 90 :: That is the share of the healthy who test negative.
- [x] 14 :: Of 1,000 people 16 ill and 98 healthy ones are called, and 16 of 114 is 14 %.
- [ ] 2 :: That would be true of a test that knows nothing. This one raises the share seven times.
hint: Take 1,000 people and count who is called.
explain: The healthy are so many that a tenth of them outnumbers all the ill. The test is good, and most positives are healthy.

=== quiz | logit-fit-and-classification-06 | An area of 0.80
skills: logit.classification
minutes: 4
level: applied

A bank's logit for unpaid loans has an area of 0.80 on new customers. What does that say?

- [ ] It is right about 80 of 100 customers. :: That is accuracy, and it needs a line. The area has none.
- [ ] Of 100 customers it flags, 80 will not pay. :: That is precision. With few defaults it can be 10 % at the same area.
- [ ] Of 100 customers with a chance of 0.80, eighty do not pay. :: That is calibration. The area would be the same if every chance were halved.
- [x] In 80 of 100 pairs a defaulter got a larger chance than a payer. :: So the bank knows whom to look at first, and nothing yet about how likely anybody is to fail.
hint: Which of these statements survives if every chance is halved?
explain: The area knows only the order. For the size of the chances ask for a calibration curve, for a decision ask for the costs.

=== quiz | logit-fit-and-classification-07 | The line comes down
skills: logit.classification
minutes: 4
level: applied

The line falls from 0.50 to 0.20, on the same cases with the same chances. What is certain?

- [x] Nobody who was called before is dropped. :: Others join them. So no yes is lost and no false alarm goes away.
- [ ] The precision falls: more noes are called. :: It usually does. It rises if yeses are commoner among those who join than among those already called.
- [ ] The accuracy falls: one half is the best line for it. :: It would be, if every chance were true. Here it rises if more than half of those who join are yeses.
- [ ] The area under the ROC curve falls. :: The area looks at all lines at once and does not know yours.
hint: Who is called now who was not called before?
explain: Found and false alarms can only go up together. Whether that is a good trade depends on who joins and on what each mistake costs.

=== truefalse | logit-fit-and-classification-08 | The best forecaster in the world
skills: logit.classification
minutes: 3
level: advanced

Somebody knows the true chance of every customer to leave a telephone company within a year. On ten thousand new customers the area under this forecaster's ROC curve will be close to 1.

answer: false
hint: Think of the town where everybody's chance is 4 or 8 %.
explain: Knowing the chance is not knowing the outcome. If the chances lie close together, a yes often comes from somebody with a smaller chance than a no. The area of the truth depends on how much people differ.
