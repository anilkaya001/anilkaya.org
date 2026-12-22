---
course: iv2sls
module: iv2sls-instruments
title: 2 · Instruments
summary: A push whose origin you know. What makes it innocent, and how innocence is argued.
---

=== read | iv2sls-instruments-01 | A push whose origin you know
skills: iv2sls.instrument-relevance, iv2sls.exclusion-restriction
minutes: 8
level: applied
figure: iv2sls/lottery

The statistician of the simulated town could not see ability, and more data did not help her. Then she hears of a scholarship. The town had more applicants than money, so it drew lots. Winners stayed in school 2.0 years longer than losers. Today they earn 0.60 more a month.

0.60/2.0 is 0.30. That is the true worth of a year, and she has still not seen anybody's ability.

## What the draw did not know

The draw never asked who was quick. So quick people are about as common among winners as among losers. The two halves differ in one thing only, the years that winning added. If their pay differs, those years did it.

A variable like this is an **instrument**. It moves $x$, and you know where it came from. It has to do three things.

| Condition | What it says | In the town | Who can vouch for it |
|---|---|---|---|
| **Relevance** | It moves $x$ | Winners stay two years longer | The data |
| **Independence** | Nothing hidden decides both it and $y$ | Lots were drawn | The story of how it was handed out |
| **Exclusion** | It reaches $y$ only through $x$ | Winning pays only by way of school | An argument |

The last two together say that the instrument has nothing to do with the error: $\Cov(z, \varepsilon) = 0$.

::: statement What an instrument finds
Let $y = \beta x + \varepsilon$, with the means taken out. If $\Cov(z, x) \neq 0$ and $\Cov(z, \varepsilon) = 0$, then

$$ {#eq:iv}
\beta = \frac{\Cov(z, y)}{\Cov(z, x)}.
$$

The same ratio in a sample tends to $\beta$ as the sample grows, however badly $x$ is tangled with $\varepsilon$.
:::

::: proof Two covariances
Take the covariance of $z$ with both sides of $y = \beta x + \varepsilon$. It gives $\Cov(z, y) = \beta\Cov(z, x) + \Cov(z, \varepsilon)$. The last term is zero. Divide by $\Cov(z, x)$, which is not.

When $z$ is 0 or 1 and a share $s$ of people has $z = 1$, a covariance with $z$ is $s(1 - s)$ times a difference of two means. The factor cancels. What is left is the difference in pay over the difference in school, 0.60/2.0.
:::

## A coin is not enough

Randomness gives you independence. It does not give you exclusion, and the two are easily confused.

During the Vietnam war the United States drew lottery numbers for the draft. Angrist used the number as an instrument for military service. In the early 1980s, he found, white veterans earned about 15 % less than similar men who had not served [@angrist1990]. Nothing could be more random than the number. But for years, men enrolled in college could defer. Card and Lemieux describe how strongly that drew men into lecture halls [@card2001].

So a bad number could push a man in two directions, into the army or into college. Both may change the rest of a life. A perfectly random push can still have two roads to the outcome.

::: pitfall Random is not the same as innocent
In the town, a winner might have spent part of the prize on a car, and the car might have led to a better job. The draw would still be fair. The ratio 0.60/2.0 would now credit the car to the school.
:::

::: aside The draw before birth
From each parent a child gets one of two copies of a gene, and chance decides which. Medicine uses that draw as an instrument and calls it Mendelian randomisation [@smith2003]. A gene that raises body weight can show what weight does to blood pressure.

The same two questions decide. One gene may do several things, so there may be other roads. And the draw is fair between brothers and sisters, not between families. Among unrelated people, genes for height also seem to lengthen schooling. Between siblings that effect is much weaker [@brumpton2020].
:::

::: practice Three sentences for every instrument
1. How was it handed out? Name the person, the rule or the accident. If each school drew its own lots, compare winners and losers of one school. If a pass mark decided, compare people [close to it on both sides](/lab/experiments-discontinuities-synthetic-control/#design-proof-fuzzy).
2. Through what does it move $x$, and by how much?
3. Which other roads lead from it to $y$, and what closes each of them?

If you cannot write the third sentence, you do not have an instrument yet.
:::

=== read | iv2sls-instruments-02 | Three famous instruments, and where each is thin
skills: iv2sls.exclusion-restriction
minutes: 10
level: applied

In the American census, people born in January had slightly less schooling than people born in December. Could a birthday tell you what school is worth?

Angrist and Krueger thought so in 1991, and a generation learned the method from their paper.

Here it is beside two others.

| Instrument | It moves | The argument | Where it is thin |
|---|---|---|---|
| Quarter of birth [@angrist1991] | Years of school | Children born early in the year may leave school after fewer years | Winter births are more often to teenage and unmarried mothers [@buckles2013] |
| A college near home [@card1993] | Years of school | Children do not choose where they grow up | Their parents do |
| Rainfall [@miguel2004] | Growth, and through it civil conflict | Nobody makes the rain | Rain moves much more than growth: a review of 289 studies found 194 variables linked to the weather [@mellon2025] |

The first two are thin on independence. Something about the family may decide both the instrument and the outcome. The third is thin on exclusion. A wet year is as random as anything on Earth, and it has a hundred roads.

None of this makes the papers wrong. It makes them arguments. And an argument can be measured.

## How much guilt can the answer bear?

"Is the instrument innocent?" has no answer in the data. "How guilty would it have to be?" has one.

::: statement A leak, divided
Let $x = \pi z + v$ and $y = \beta x + \delta z + e$, with $z$ unrelated to $v$ and $e$. The number $\delta$ is the leak: what the instrument does to $y$ by every other road. The instrument's ratio tends to

$$ {#eq:leak}
\beta + \frac{\delta}{\pi}.
$$
:::

::: proof The leak in the ratio
$\Cov(z, x) = \pi\Var(z)$ and $\Cov(z, y) = \beta\,\pi\Var(z) + \delta\Var(z)$. Divide the second by the first.
:::

The leak is divided by the first stage. If a scholarship adds two years, a leak of 0.10 moves the answer by 0.05. If it adds a fifth of a year, the same leak moves it by 0.50. A push that is hardly felt turns a small sin into a large one.

::: example Copper: is time innocent?
What moves the supply of copper and leaves demand alone? One candidate is time. Mines and smelters get better every year. Hold income and the price of aluminium fixed. Then each year lowered the price of copper by 4.7 % and raised consumption by 3.1 %. The ratio is −0.66, a demand curve that slopes down at last.

It counts only if the wish for copper, at a given income and price, did not grow by itself. New uses for copper would be a leak. Suppose they added a fixed share each year.

| Demand grew by itself, a year | Elasticity |
|---|---|
| 0 % | −0.66 |
| 1 % | −0.45 |
| 2 % | −0.23 |
| 3.1 % | 0.00 |

In these years much of the world got electricity, plumbing and cars. One per cent a year is easy to believe, so −0.66 is not safe. The estimate stays below zero up to a leak of 3.1 %. But that 3.1 % has a standard error of 0.9, so from a leak of 1.3 % on, the data can no longer rule out zero. If some years are noisier than others, the error is 1.2, and a leak of 0.7 % is enough. So one per cent a year leaves even the sign in doubt. Now you can argue about a number and not about a word.
:::

The last row needs no search. The leak that would erase the result is the whole effect of the instrument on the outcome, here 3.1 % a year. Take about two standard errors from it, and you have the leak that makes the result doubtful.

::: pitfall Strength is no alibi
A first-stage $F$ of 500 says that the instrument moves $x$. It says nothing about its other roads. With a large sample and a leak, 2SLS gives a wrong answer with a very small standard error.
:::

::: practice Print the leak
- Give three numbers in every table: the effect of the instrument on $x$, its effect on $y$, and the ratio.
- Say how large a leak would change your conclusion, and why you doubt that it is so large.
- Ask what the data can add. Is there a group [where the push cannot work](/lab/instrumental-variables-2sls/#iv2sls-instruments-03)?

Cinelli and Hazlett turn such statements into numbers for every table, with bounds taken from what the observed variables can explain [@cinelli2025]. For OLS the same question is [how strong a hidden cause would have to be](/lab/ordinary-least-squares/#ols-controls-strength).
:::

```python check
import numpy as np, statsmodels.api as sm
d = sm.datasets.copper.load_pandas().data
q, p, i, a = [np.log(d[c].to_numpy(float)) for c in
              ("WORLDCONSUMPTION", "COPPERPRICE", "INCOMEINDEX", "ALUMPRICE")]
X = np.column_stack([np.ones(25), i, a, d["TIME"]])
first = np.linalg.lstsq(X, p, rcond=None)[0][3]
reduced = np.linalg.lstsq(X, q, rcond=None)[0][3]
assert abs(first + .047) < .0005 and abs(reduced - .031) < .0005
for leak, want in [(0, -.66), (.01, -.45), (.02, -.23), (.031, 0)]:
    assert abs((reduced - leak)/first - want) < .006, leak
for kind, width, enough in [("nonrobust", 0.9, 1.3), ("HC1", 1.2, 0.7)]:
    error = sm.OLS(q, X).fit(cov_type=kind).bse[3]
    assert round(100*error, 1) == width, error
    assert round(100*(reduced - 2.08*error), 1) == enough, reduced - 2.08*error
```

=== code | iv2sls-instruments-03 | Look where the push cannot work
skills: iv2sls.exclusion-restriction
minutes: 11
level: applied

One applicant in four had left school for good before the lots were drawn. Winning could not add a day to their schooling. So if winners among them earn more than losers, winning pays by another road.

The code runs two simulated towns. In the first, winning helps only through school. In the second, winners also meet employers at a dinner, which adds 0.30 to their pay. In both, a year of school is worth 0.30. Predict what 2SLS says in the second town.

```python
import numpy as np

rng = np.random.default_rng(12)

def town(leak, n=10_000):
    ability = rng.normal(size=n)
    won = rng.random(n) < 0.5
    # out of school for good before the draw
    left = rng.random(n) < 0.25
    years = 12 + 2*(won & ~left) + ability + 0.9*rng.normal(size=n)
    pay = 0.30*years + 1.2*ability + leak*won + 0.6*rng.normal(size=n)
    return won, left, years, pay

def gap(v, won):
    a, b = v[won], v[~won]
    se = np.sqrt(a.var()/len(a) + b.var()/len(b))
    return a.mean() - b.mean(), se

for name, leak in [("Winning helps only through school", 0.0),
                   ("Winners also meet employers", 0.30)]:
    won, left, years, pay = town(leak)
    in_school = ~left
    school, _ = gap(years[in_school], won[in_school])
    reward, _ = gap(pay[in_school], won[in_school])
    other, se = gap(pay[left], won[left])
    print(name)
    print(f"  2SLS, still in school         {reward/school:.2f}")
    print(f"  prize to those who had left   {other:.2f} (se {se:.2f})")
    clean = (reward - other)/school
    print(f"  2SLS with that taken out      {clean:.2f}")
```

In the second town 2SLS says 0.44. The formula promised 0.45, because a leak of 0.30 over a push of 2.0 years adds 0.15. The leak shows up where the push could not work, four and a half standard errors from zero. Take it out, and the answer comes home.

That last step borrows something. It assumes that the dinner was worth the same to both groups. Van Kippersluis and Rietveld give the method and its standard errors [@kippersluis2018]. They build on Conley, Hansen and Rossi, who showed how to widen an interval for a leak that you think possible [@conley2012]. A check like this has a catch of its own. It also tests the shape of your equation, so it can raise an alarm over an innocent design [@danieli2026].

```python check
assert 4.4 < other/se < 4.6 and round(reward/school, 2) == 0.44
assert abs(clean - 0.30) < 0.02 and reward/school > 0.40
```

=== interactive | iv2sls-instruments-04 | A small leak and a weak push
skills: iv2sls.exclusion-restriction, iv2sls.instrument-relevance
minutes: 7
level: applied
param: pi | Years of school that winning adds | 0.1 to 3 by 0.1 | 2
param: leak | What winning adds to pay by another road | −0.5 to 0.5 by 0.05 | 0.1

A year of school is worth 0.30. The curve shows what 2SLS tends to for every strength of the push, given your leak. The other curve is OLS, which suffers from ability and only a little from the leak.

Keep the leak at 0.10 and weaken the push. At which strength does the cure become worse than the disease?

```python
import numpy as np
import matplotlib.pyplot as plt

pi, leak = {{pi}}, {{leak}}
true = 0.30

def iv(push):
    return true + leak/push

def ols(push):
    # ability adds 1.2; half of the people win; the leak rides along
    moved = push/4
    return true + (1.2 + leak*moved)/(push**2/4 + 1.81)

push = np.linspace(0.08, 3, 400)
plt.figure(figsize=(6, 3.7))
plt.plot(push, iv(push), color="C1", label="2SLS")
plt.plot(push, ols(push), color="C2", label="OLS")
plt.axhline(true, color="C3", ls=":", label="truth")
plt.plot([pi], [iv(pi)], "o", color="C1", ms=8)
plt.plot([pi], [ols(pi)], "o", color="C2", ms=8)
plt.ylim(-1, 2)
plt.xlabel("years of school that winning adds")
plt.ylabel("what each method tends to")
plt.legend()

print(f"truth {true:.2f}")
for name, method in [("2SLS", iv), ("OLS", ols)]:
    b = method(pi)
    print(f"{name:5s} {b:.2f}, off by {b - true:+.2f}")
worse = abs(iv(pi) - true) > abs(ols(pi) - true)
print("here the cure is worse than the disease" if worse
      else "here the instrument is the better guide")
```

With a leak of 0.10 the two curves cross where winning adds 0.15 years. An instrument is not better than OLS by nature. You trade a covariance that you know is there for a leak that you believe is small. Then the leak is divided by the strength of the push.

```python check
for push, worse in [(0.145, True), (0.155, False)]:
    off = 0.10/push, (1.2 + 0.10*push/4)/(push**2/4 + 1.81)
    assert (off[0] > off[1]) == worse
```

=== quiz | iv2sls-instruments-05 | The nearest hospital
skills: iv2sls.instrument-relevance
minutes: 4
level: applied

You want to know whether treatment in a specialised hospital saves lives. Your instrument is the distance from home to the nearest one. Which of these claims can your data settle?

- [x] People who live nearer are treated there more often. :: Both columns are in the data. This is the first stage.
- [ ] Distance matters for survival only through the treatment. :: Ambulances take longer over long roads as well. No column shows that road closed.
- [ ] People who live nearer are not healthier to begin with. :: You can compare the traits you recorded. The ones you did not record stay open.
- [ ] All three, once the sample is large enough. :: The last two are about things outside the table, and rows do not add columns.
hint: Which claim speaks only of columns you have?
explain: Relevance is a fact about observed variables. Independence and exclusion are claims about how the world works, which data can shake and never prove.

=== quiz | iv2sls-instruments-06 | A tax with two uses
skills: iv2sls.first-stage
minutes: 4
level: applied

A state raises its cigarette tax and spends the revenue on clinics for pregnant women. A study uses the tax as an instrument for smoking, with birth weight as the outcome. The first-stage F is 300. What does 2SLS report?

- [ ] The effect of smoking, with no room for bias at this F. :: F measures how well the tax moves smoking. It is blind to the clinics.
- [ ] Less harm from smoking than there is. :: The clinics help smokers too. Whoever they help, birth weight rises with the tax, and 2SLS puts that down to less smoking.
- [x] More harm from smoking than there is. :: The clinics' help is credited to the fall in smoking.
- [ ] The right effect with a standard error that is too small. :: The leak moves the centre, not only the width.
hint: The tax lowers smoking and raises birth weight by a second road. What is the sign of δ/π?
explain: The leak δ is positive and the first stage π is negative, so δ/π is negative. The estimate is further below zero than the truth.

=== truefalse | iv2sls-instruments-07 | Drawn by lot
skills: iv2sls.exclusion-restriction
minutes: 2
level: applied

An instrument that was drawn by lot cannot break the exclusion restriction.

answer: false
hint: What does a lottery guarantee, and what does it not?
explain: The draw guarantees that winners and losers were alike beforehand. It cannot stop winning from touching the outcome by a second road, such as a car bought with the prize.

=== multi | iv2sls-instruments-08 | What rain does besides
skills: iv2sls.exclusion-restriction
minutes: 4
level: applied

Rain in the growing season is used as an instrument for farm income, with local armed conflict as the outcome. Which facts would count against the exclusion restriction? Choose every one that does.

- [x] Muddy roads stop armed groups from moving. :: Rain reaches conflict without passing through income.
- [x] Wet years bring malaria, which empties villages. :: A second road, by way of health.
- [ ] Farm income falls in dry years. :: That is relevance, the road you want.
- [ ] Rain varies a good deal from district to district. :: That gives the instrument something to work with.
- [ ] Conflict is more common where farm income is low. :: That is the effect under study, or a hidden cause of both. It does not involve rain.
hint: For each fact, draw the arrow. Does it leave from rain and arrive at conflict without touching income?
explain: Exclusion fails when the instrument has a road of its own to the outcome. The first two facts are such roads.
