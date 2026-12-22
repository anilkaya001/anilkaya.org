---
course: causalml
module: causalml-robust
title: 3 · Two chances to be right
summary: Who can stand in for a treated person, how loudly each one may speak, and a score that forgives one wrong model.
---

=== read | causalml-robust-overlap | The same 185 men, a gain or a loss
skills: causalml.overlap
minutes: 10
level: advanced

In the 1970s an American programme gave work to people who had hardly any. A coin decided who got in. For 185 of the men there is a clean answer: in 1978 they earned 1,794 dollars more than the men who had lost the toss.

Now take the coin away. You have the same 185 men and a national survey of almost 16,000 others. Compare the averages, and the programme cost these men 8,497 dollars.

| The 185 men compared with | What those earned in 1975 | Gap in 1978, in dollars |
|---|---|---|
| the men who lost the toss | 1,270 | +1,794 |
| men in a first survey | 13,650 | −8,497 |
| men in a second survey | 19,060 | −15,204 |

The 185 had earned 1,530 dollars in 1975. The figures are from Imbens and Xu, who went back to this famous comparison of 1986 with the tools of today [@imbensxu2025].

Nothing happened to the 185 between the lines of the table. Only the others changed. Most men in the surveys had steady jobs. They would have earned more with a programme or without one.

So who can stand in for a trained man? Somebody with the same past who was not trained. This module asks whether there is such a person, how many there are, and how loudly each of them may speak.

## One number for a whole past

Let $x$ be everything that was known about a person beforehand. Some pasts nearly always lead into the programme, and some never do. Write $e(x) = \P(d = 1 \mid x)$ for the chance of treatment among people with the past $x$. It is called the **propensity score**.

A person who had one chance in fifty and got in anyway is a rare guest among the treated. Nobody else there knows what such a life looks like. So let that one person speak for fifty.

::: statement What a comparison can give
Let $y(1)$ and $y(0)$ be the outcomes with and without treatment, and $y$ the one that happened. Assume:

1. **No hidden reason.** Among people with the same $x$, treatment has nothing to do with $(y(1), y(0))$.
2. **Overlap.** $0 < e(x) < 1$ for every $x$ that occurs.

Then the average effect over all people is

$$ {#eq:weights}
\E[y(1) - y(0)] = \E\Big[\frac{d\,y}{e(x)}\Big] - \E\Big[\frac{(1-d)\,y}{1-e(x)}\Big].
$$

And $x$ may be forgotten once $e(x)$ is known: among people with the same chance, treatment has nothing to do with $(y(1), y(0))$ either.
:::

::: proof Both claims in a few lines
Where $d = 1$, the outcome is $y(1)$. Fix $x$. By the first assumption, the average of the product is the product of the averages:

$$
\E\Big[\frac{d\,y}{e(x)} \,\Big|\, x\Big] = \frac{\E[d \mid x]\;\E[y(1) \mid x]}{e(x)} = \E[y(1) \mid x].
$$

Overlap allows the division. Average over $x$, and the first term is $\E[y(1)]$. The second works in the same way with $1-d$ and $1 - e(x)$.

For the last claim, take people with the same chance $p = e(x)$ and the same $(y(1), y(0))$. By the first assumption each of them was treated with chance $e(x)$, which is $p$. So the share treated among them is $p$, whatever $(y(1), y(0))$ may be. That is what it means to have nothing to do with each other.
:::

Rosenbaum and Rubin proved the last claim in 1983 [@rosenbaum1983]. A form with thirty questions becomes one number. The weights are older. Horvitz and Thompson wrote them down in 1952, for samples in which some are more likely to be drawn than others [@horvitz1952].

## The assumption you can see

The first assumption is an argument, and no table can prove it. The second is a picture. Estimate $e(x)$ for everybody and draw it twice, once for the treated and once for the others. Where one group stands alone, nobody can stand in for anybody.

A large part of the 16,000 had no real chance of being in the programme. Imbens and Xu trimmed both sides and then looked for one counterpart to each trained man. From the first survey 164 men remain, beside 164 of the 185.

| Gap in 1978, in dollars | First survey | Second survey |
|---|---|---|
| All men | −8,497 | −15,204 |
| Comparable men only | +1,483 | −1,505 |
| The coin's answer for those men | +1,911 | +306 |

Ten thousand dollars of nonsense are gone, and nobody had to write down a formula for pay.

::: pitfall Repaired is not proved
In the first survey the new number is close to the coin's. It looks like a triumph. Then the authors asked a question whose answer is known. Take pay in 1975, from before the training, as if it were the outcome, and hide it from the method. What did the training do to it? Nothing, of course. Yet every method they tried found a large loss, with the trimming and without it.

Either the pay of 1975 is the one fact that makes these men comparable, or something nobody wrote down still separates them. The test cannot say which. So the good number for 1978 is no proof.
:::

::: practice Before you estimate anything
- Draw $e(x)$ for both groups in one picture. Count the people who stand where the other group is missing.
- Ask for the effect on an outcome from before the treatment. If you find one, the first assumption has failed.
- Say whose effect you report. The effect on the treated, the ATT of [difference in differences](/lab/difference-in-differences/#did-idea-01), needs an untreated person for each treated one, so only $e(x) < 1$. The effect on everybody needs both halves.
:::

=== interactive | causalml-robust-dial | Choose harder, keep fewer
skills: causalml.overlap
minutes: 6
level: advanced
param: pull | How strongly the office chooses | 0 to 3 by 0.25 | 0.75
param: cut | Leave out chances below | 0 to 0.2 by 0.02 | 0

Two thousand people out of work, simulated. An office sends the youngest and the oldest to a course. The young gain from it and the oldest lose a little; over all ages the gain is 1.0, in thousands a year. Bars above the line are people who went, bars below are people who did not.

Start at 0, where only a coin decides. Raise the first slider and say when you would stop believing the answer. Then leave out the thin ends. The answer grows steadier. Does it still answer the same question?

```python
import numpy as np
import matplotlib.pyplot as plt

rng = np.random.default_rng(207)
pull, cut, n = {{pull}}, {{cut}}, 2000
age = rng.uniform(20, 60, n)
# last pay and schooling, and age from -1 at twenty to 1 at sixty
last, school = rng.normal(size=(2, n))
u = (age - 40)/20
chance = 1/(1 + np.exp(-pull*(3*u**2 - 1 - 0.5*u - 0.3*last)))
went = rng.random(n) < chance
gain = 1 - 1.5*u
pay = 20 - 5*u**2 + 2*last + school + 2*rng.normal(size=n) + went*gain

keep = (chance >= cut) & (chance <= 1 - cut)
w = np.where(went, 1/chance, 1/(1 - chance))
yes, no = went & keep, ~went & keep

def voices(who):
    # how many equal voices these unequal weights are worth
    return w[who].sum()**2/(w[who]**2).sum()

raw = pay[went].mean() - pay[~went].mean()
answer = np.average(pay[yes], weights=w[yes])
answer -= np.average(pay[no], weights=w[no])
loudest = max(w[g].max()/w[g].sum() for g in (yes, no))
print(f"went: {yes.sum()} people speak like {voices(yes):.0f}")
print(f"did not: {no.sum()} people speak like {voices(no):.0f}")
print(f"the loudest carries {loudest:.1%} of its average")
print(f"plain difference {raw:+.2f}, weighted {answer:+.2f}")
print(f"truth for the {keep.sum()} people kept {gain[keep].mean():+.2f}")

bins = np.linspace(0, 1, 41)
plt.figure(figsize=(6, 3.7))
for who, up, colour in ((went, 1, "C1"), (~went, -1, "C0")):
    height = np.histogram(chance[who], bins)[0]
    plt.bar(bins[:-1], up*height, 0.025, align="edge", color=colour)
plt.axhline(0, color="C3", lw=0.8)
for edge in (cut, 1 - cut):
    plt.axvline(edge, color="C2", ls=":")
plt.xlabel("chance of being sent to the course")
plt.ylabel("people: did not go, went")
plt.gca().yaxis.set_major_formatter(lambda v, k: f"{abs(v):.0f}")
```

At strength 3 there are still 1,100 people who did not go. They speak like seven, and one of them carries a third of their average. This office was unlucky in its loudest voice, and the answer jumps to 2.4. Over 1,500 such offices the weighted answer stays centred near 1. Its spread grows: 0.15 at strength 0, 0.25 at 1.5, and 0.60 at 3.

Leaving out the ends brings the voices back. It also sends the youngest home, and they gain the most. So the truth itself moves.

```python check
import numpy as np
def office(rng, pull, n=2000):
    age = rng.uniform(20, 60, n)
    last, school = rng.normal(size=(2, n))
    u = (age - 40)/20
    chance = 1/(1 + np.exp(-pull*(3*u**2 - 1 - 0.5*u - 0.3*last)))
    went = rng.random(n) < chance
    pay = (20 - 5*u**2 + 2*last + school + 2*rng.normal(size=n)
           + went*(1 - 1.5*u))
    w = np.where(went, 1/chance, 1/(1 - chance))
    a = np.average(pay[went], weights=w[went])
    b = np.average(pay[~went], weights=w[~went])
    v = w[~went]
    return a - b, (~went).sum(), v.sum()**2/(v**2).sum(), v.max()/v.sum()
at3 = office(np.random.default_rng(207), 3.0)
assert at3[1] == 1100 and round(at3[2]) == 7 and 0.32 < at3[3] < 0.38
assert round(at3[0], 1) == 2.4
rng = np.random.default_rng(1)
for pull, spread in ((0, 0.15), (1.5, 0.25), (3, 0.60)):
    S = np.array([office(rng, pull)[0] for _ in range(600)])
    assert abs(S.std() - spread) < 0.1*spread + 0.02, (pull, S.std())
```

=== read | causalml-robust-twice | Two chances to be right
skills: causalml.doubly-robust
minutes: 12
level: advanced

Take the office of the dial at strength 1.5. A year later the people who went to the course earn a thousand less than those who did not. The truth, known because this world is simulated, is a gain of a thousand.

The file holds age, last pay and schooling. Two roads lead from it to the effect.

**Model the pay.** Predict what each person would earn with the course and without it, and average the difference. **Model the choice.** Estimate each person's chance of going, and weigh by one over it.

Each road is as good as its model. Here both truths bend. Pay is highest at forty and lower at both ends of a working life, and the office takes both ends. A straight line in age sees neither.

Now put both models into one formula, and let each of them be right or wrong. These are averages over 3,000 simulated offices.

| Average estimate, truth +1.00 | Pay: a curve in age | Pay: a straight line |
|---|---|---|
| **Choice: a curve in age** | +1.00 | +0.99 |
| **Choice: a straight line** | +1.00 | −0.60 |

Three cells of four are right. You need one good model, and you need not know which of the two it is.

::: statement The doubly robust score
Let $\mu_1(x)$ and $\mu_0(x)$ be the mean outcomes with and without treatment. A hat marks a guess, made on other people, with $\hat e$ strictly between 0 and 1. Each person gets the score

$$ {#eq:score}
\begin{aligned}
\psi_i = {}& \hat\mu_1(x_i) - \hat\mu_0(x_i)\\
&+ \frac{d_i\,\big(y_i - \hat\mu_1(x_i)\big)}{\hat e(x_i)} - \frac{(1-d_i)\big(y_i - \hat\mu_0(x_i)\big)}{1-\hat e(x_i)}.
\end{aligned}
$$

If there is no hidden reason and there is overlap, the mean of the scores misses the average effect by

$$ {#eq:product}
\E\Big[(e - \hat e)\Big(\frac{\mu_1 - \hat\mu_1}{\hat e} + \frac{\mu_0 - \hat\mu_0}{1 - \hat e}\Big)\Big].
$$

That is zero if $\hat e$ is right, whatever $\hat\mu_1, \hat\mu_0$ are. It is also zero if they are right, whatever $\hat e$ is.

**For the treated alone** the same holds for

$$ {#eq:treated}
\frac{1}{\P(d=1)}\,\E\Big[\Big(d - \frac{(1-d)\,\hat e}{1-\hat e}\Big)\big(y - \hat\mu_0\big)\Big],
$$

which misses the ATT by $\E\big[(e - \hat e)(\mu_0 - \hat\mu_0)/(1-\hat e)\big]/\P(d=1)$.
:::

Read the score from left to right. First comes a prediction. Then comes a correction: what the prediction missed among the treated and among the others, weighed up to everybody. If the predictions are right, the misses average out, and wrong weights do no harm. If the weights are right, the correction puts back exactly what the predictions got wrong.

::: proof The bias is a product
Fix $x$. The guesses are then plain numbers, because they were made on other people. By the first assumption, $d(y - \hat\mu_1)$ has mean $e\,(\mu_1 - \hat\mu_1)$. So the treated half of the score misses $\mu_1$ by

$$
\hat\mu_1 - \mu_1 + \frac{e\,(\mu_1 - \hat\mu_1)}{\hat e} = \frac{(e - \hat e)(\mu_1 - \hat\mu_1)}{\hat e}.
$$

The other half misses $\mu_0$ by the same expression with $1-e$ and $1-\hat e$ in the place of $e$ and $\hat e$, which is $-(e - \hat e)(\mu_0 - \hat\mu_0)/(1-\hat e)$. Subtract the halves and average over $x$: this is [eq:product].

For the treated alone, the bracket times $y - \hat\mu_0$ has mean, at a fixed $x$,

$$
e\,(\mu_1 - \mu_0) + (\mu_0 - \hat\mu_0)\Big(e - \frac{(1-e)\,\hat e}{1-\hat e}\Big).
$$

The first term, averaged over $x$ and divided by $\P(d=1)$, is the ATT. The last bracket is $(e - \hat e)/(1-\hat e)$.
:::

Robins, Rotnitzky and Zhao built such estimators in 1994 for tables with holes in them [@robins1994]. The outcome you never saw is such a hole. Bang and Robins gave the property its plainest description: two chances, instead of only one [@bang2005].

## Why machines may be used here

The bias is not a sum of two errors. It is their product. Two models that are each off by a tenth leave an error of about a hundredth. That is why flexible learners can do both jobs. They are never exactly right, and here they do not have to be. [Module 2](/lab/causal-machine-learning/#causalml-orthogonal-floor) finds the same product for a treatment of any size. It also shows why the guess for a person must come from people other than that person.

::: pitfall Where the forgiveness ends
**Both wrong is wrong.** Kang and Schafer built a world in which both models are a little off. They tried many versions of the idea, and none improved on a plain regression [@kang2007]. The product in [eq:product] is divided by the chances, so a few tiny ones can blow up a small error.

**The error bar gets one chance only.** With the curve for pay and the straight line for the choice, the estimate is centred. But the usual 95 % interval covers the truth in 90 % of the offices, because its length trusts both models.
:::

::: practice Three numbers side by side
- The estimate is the mean of the scores. Its standard error is their spread over $\sqrt n$.
- Print the regression, the weighted and the doubly robust answer next to each other. If they disagree, one of your models is wrong, and you know where to look.
- Write: "The effect is 1.04 (0.12). The chances of treatment run from 0.04 to 0.99, and the largest weight is 31."
:::

```python check
import numpy as np
def logit(Z, d):
    b = np.zeros(Z.shape[1])
    for _ in range(8):
        p = 1/(1 + np.exp(-Z @ b))
        b += np.linalg.solve((Z.T*(p*(1 - p))) @ Z, Z.T @ (d - p))
    return 1/(1 + np.exp(-Z @ b))
rng, n, R = np.random.default_rng(2), 2000, 600
S = []
for _ in range(R):
    age = rng.uniform(20, 60, n)
    last, school = rng.normal(size=(2, n))
    u = (age - 40)/20
    chance = 1/(1 + np.exp(-1.5*(3*u**2 - 1 - 0.5*u - 0.3*last)))
    d = (rng.random(n) < chance)*1.0
    y = 20 - 5*u**2 + 2*last + school + 2*rng.normal(size=n)
    y += d*(1 - 1.5*u)
    line = np.column_stack([np.ones(n), u, last, school])
    curve = np.column_stack([line, u**2])
    e = [logit(Z, d) for Z in (curve, line)]
    fit = lambda Z, g: Z @ np.linalg.lstsq(Z[g], y[g], rcond=None)[0]
    m = [(fit(Z, d == 1), fit(Z, d == 0)) for Z in (curve, line)]
    row = [y[d == 1].mean() - y[d == 0].mean()]
    for a in (0, 1):
        for (m1, m0) in m:
            s = m1 - m0 + d*(y - m1)/e[a] - (1 - d)*(y - m0)/(1 - e[a])
            row += [s.mean(), abs(s.mean() - 1) < 1.96*s.std()/n**0.5]
    S.append(row)
S = np.mean(S, 0)
assert abs(S[0] + 1.01) < 0.03, S
for k, told in ((1, 1.0), (3, 0.99), (5, 1.0), (7, -0.60)):
    assert abs(S[k] - told) < 0.03, S
assert 0.87 < S[6] < 0.93 and S[2] > 0.93, S
```

=== code | causalml-robust-programme | A loss of a thousand that was a gain
skills: causalml.doubly-robust
minutes: 11
level: advanced

The office at work once, as you would receive the file. It holds 2,000 people, their age, last pay and schooling, who went to the course, and what each earned a year later, in thousands. The truth is +1.00.

The code fits both models by hand, first with a straight line in age and then with a curve. Five estimates come out. Which ones do you expect to miss?

```python
import numpy as np
import matplotlib.pyplot as plt

rng = np.random.default_rng(15)
n = 2000
age = rng.uniform(20, 60, n)
last, school = rng.normal(size=(2, n))
u = (age - 40)/20
chance = 1/(1 + np.exp(-1.5*(3*u**2 - 1 - 0.5*u - 0.3*last)))
d = (rng.random(n) < chance)*1.0
pay = 20 - 5*u**2 + 2*last + school + 2*rng.normal(size=n)
# what the course adds: +1.00 on average
pay += d*(1 - 1.5*u)

line = np.column_stack([np.ones(n), u, last, school])
curve = np.column_stack([line, u**2])

def chances(Z):
    # a logit, by eight steps of Newton's method
    b = np.zeros(Z.shape[1])
    for _ in range(8):
        p = 1/(1 + np.exp(-Z @ b))
        b += np.linalg.solve((Z.T*(p*(1 - p))) @ Z, Z.T @ (d - p))
    return 1/(1 + np.exp(-Z @ b))

def predict(Z, group):
    # what everybody would earn if they were like this group
    return Z @ np.linalg.lstsq(Z[group], pay[group], rcond=None)[0]

def scores(choice, outcome):
    e = chances(choice)
    m1, m0 = predict(outcome, d == 1), predict(outcome, d == 0)
    fix1, fix0 = d*(pay - m1)/e, (1 - d)*(pay - m0)/(1 - e)
    return m1 - m0 + fix1 - fix0

went, stayed = pay[d == 1], pay[d == 0]
rows = [("plain difference", went.mean() - stayed.mean(),
         np.sqrt(went.var()/len(went) + stayed.var()/len(stayed)))]
for name, choice, outcome in [
        ("both lines", line, line),
        ("choice curved", curve, line),
        ("pay curved", line, curve),
        ("both curved", curve, curve)]:
    s = scores(choice, outcome)
    rows.append((name, s.mean(), s.std()/np.sqrt(n)))

plt.figure(figsize=(6, 3.7))
for k, (name, est, se) in enumerate(rows):
    print(f"{name:18s}{est:+.2f}  (se {se:.2f})")
    hit = abs(est - 1) < 1.96*se
    plt.errorbar(est, -k, xerr=1.96*se, fmt="o",
                 color="C1" if hit else "C2")
e = chances(curve)
largest = max((1/e[d == 1]).max(), (1/(1 - e[d == 0])).max())
print(f"chances from {e.min():.2f} to {e.max():.2f}, "
      f"largest weight {largest:.0f}")
plt.axvline(1, color="C3", ls=":")
plt.yticks([-k for k in range(5)], [row[0] for row in rows])
plt.xlabel("effect on pay a year later, in thousands")
```

The plain difference and the two straight lines agree on a loss, with small error bars. Agreement between wrong answers is no comfort. As soon as one of the two models bends, the answer turns into a gain. The version with both curved costs a little precision against the one with pay alone, and buys the second chance with it.

```python check
got = {name: (round(est, 2), round(se, 2)) for name, est, se in rows}
assert got["plain difference"][0] < -0.9 and got["both lines"][0] < -0.4
assert all(abs(got[k][0] - 1) < 0.1 for k in
           ("choice curved", "pay curved", "both curved")), got
assert got["both curved"] == (1.04, 0.12), got
assert (round(e.min(), 2), round(e.max(), 2)) == (0.04, 0.99)
assert round(largest) == 31, largest
```

=== codechallenge | causalml-robust-score | Write the score that forgives
skills: causalml.doubly-robust
minutes: 12
level: advanced

Write `doubly_robust(y, d, e, m1, m0)`. The arguments hold, for each person, the outcome, the treatment, the guessed chance of treatment, and the guessed outcomes with and without it. Return the estimate and its standard error.

The tests then spoil your guesses on purpose: first the pay, then the chances, then both.

```python starter
import numpy as np

rng = np.random.default_rng(15)
n = 2000
age = rng.uniform(20, 60, n)
last, school = rng.normal(size=(2, n))
u = (age - 40)/20
chance = 1/(1 + np.exp(-1.5*(3*u**2 - 1 - 0.5*u - 0.3*last)))
d = (rng.random(n) < chance)*1.0
# the mean pay of such a person, without the course and with it
without = 20 - 5*u**2 + 2*last + school
with_it = without + 1 - 1.5*u
y = np.where(d == 1, with_it, without) + 2*rng.normal(size=n)

def doubly_robust(y, d, e, m1, m0):
    # one score for each person
    psi = ...
    # the estimate and its standard error
    return ..., ...
```

```python tests
three = np.array([[4, 1, 3], [1, 0, 1], [0.5, 0.2, 0.8],
                  [3, 2, 1], [1, 1, 1]])
got = doubly_robust(*three)
assert np.ndim(got[0]) == 0, "return two numbers, not one for each person"
right = np.array([2 + 1/0.5, 1 - 0, 0 + 2/0.8])
assert np.isclose(got[0], right.mean()), f"three people score {right}"
assert np.isclose(got[1], right.std()/3**0.5, rtol=0.25), \
    "the standard error is the spread of the scores over the root of n"
flat, half = np.full(n, 20.0), np.full(n, 0.5)
for told, *guess in [
        ("all guesses right", chance, with_it, without),
        ("pay guessed as 20 for all", chance, flat, flat),
        ("chance guessed as one half", half, with_it, without),
        ("both of these wrong", half, flat, flat)]:
    b, se = doubly_robust(y, d, *guess)
    print(f"{told:28s}{b:+.2f}  (se {se:.2f})")
print("The truth is +1.00. One good guess was enough, whichever it was.")
```

```python solution
import numpy as np

rng = np.random.default_rng(15)
n = 2000
age = rng.uniform(20, 60, n)
last, school = rng.normal(size=(2, n))
u = (age - 40)/20
chance = 1/(1 + np.exp(-1.5*(3*u**2 - 1 - 0.5*u - 0.3*last)))
d = (rng.random(n) < chance)*1.0
without = 20 - 5*u**2 + 2*last + school
with_it = without + 1 - 1.5*u
y = np.where(d == 1, with_it, without) + 2*rng.normal(size=n)

def doubly_robust(y, d, e, m1, m0):
    psi = m1 - m0 + d*(y - m1)/e - (1 - d)*(y - m0)/(1 - e)
    return psi.mean(), psi.std()/np.sqrt(len(y))
```

hint: Start with the prediction, `m1 - m0`. Add its miss for the treated, take away its miss for the others.
hint: The miss of a treated person is `y - m1`, and it is divided by `e`. The miss of the others is `y - m0`, divided by `1 - e`.
hint: The standard error is `psi.std()/np.sqrt(len(y))`.
success: You guessed the same pay for everybody and still found the gain, because the chances were right.

```python check
b = [doubly_robust(y, d, *g) for g in [(chance, with_it, without),
     (chance, np.full(n, 20.), np.full(n, 20.)),
     (np.full(n, .5), with_it, without),
     (np.full(n, .5), np.full(n, 20.), np.full(n, 20.))]]
assert all(abs(v[0] - 1) < 2*v[1] for v in b[:3]), b
assert b[3][0] < -0.5, b
```

=== read | causalml-robust-best | Throw away the true chances
skills: causalml.doubly-robust, causalml.overlap
minutes: 11
level: advanced

An office tosses 2,000 coins to fill a course. Suppose that the course does nothing and that everybody earns exactly 20. The coins come up heads 1,034 times.

You know the chance: one half. So each person counts double, and the weighted answer is

$$
\frac{2 \times 1{,}034 \times 20 - 2 \times 966 \times 20}{2{,}000} = 1.36 .
$$

A gain of 1,360 from a course that does nothing, among people who all earn the same.

Now forget what you know. Use the share that came up, 0.517. The answer is 20 − 20 = 0.

**The true chance says what the coins could have done. The share says what they did.** For an average you want the second.

The office of this module, which prefers the young and the old, shows the same. Here is how far the estimates spread over 3,000 offices.

| Recipe | Spread of the estimate |
|---|---|
| Weights from the true chances | 1.12 |
| Weights from estimated chances | 0.49 |
| the same, each group's weights divided by their sum | 0.17 |
| The doubly robust score | 0.12 |
| The best that is possible | 0.12 |

Hirano, Imbens and Ridder proved in 2003 that weights from estimated chances can reach the best possible precision. Weights from the true ones cannot [@hirano2003]. It takes a flexible estimate, whose terms grow with the sample. The small logit of the table gets only part of the way. But what is this best?

::: statement The bound
Let $\sigma_1^2(x)$ and $\sigma_0^2(x)$ be the variances of $y(1)$ and $y(0)$ given $x$. Let $\tau(x) = \mu_1(x) - \mu_0(x)$. The score with all functions right has variance

$$ {#eq:bound}
V = \E\Big[\frac{\sigma_1^2(x)}{e(x)} + \frac{\sigma_0^2(x)}{1-e(x)}\Big] + \Var\big(\tau(x)\big).
$$

1. In large samples no regular estimator of the average effect has a variance below $V/n$, whether $e(x)$ is known or not. Regular means that its law does not jump when the truth moves by a hair.
2. Weights from the true chances have a larger one, $V/n$ plus

$$
\frac{1}{n}\,\E\Big[e(1-e)\Big(\frac{\mu_1}{e} + \frac{\mu_0}{1-e}\Big)^2\Big].
$$
:::

Look at what stands in the second line: the mean outcomes themselves. Add 100 to everybody's pay, and the effect stays the same, but the weighted answer gets wilder. The doubly robust score takes the level out before it weighs.

::: proof The variance, the excess, and why nobody does better
**The variance.** Given $x$ and $d$, the two misses in the score have mean zero. So the score is $\tau(x)$ plus noise that is unrelated to it. The noise has variance $\sigma_1^2/e^2$ with chance $e$ and $\sigma_0^2/(1-e)^2$ with chance $1-e$. Average, and [eq:bound] follows.

**The excess.** Collect terms. With all functions right, the weighted score differs from the doubly robust one by

$$
\frac{d\,y}{e} - \frac{(1-d)\,y}{1-e} - \psi = (d - e)\Big(\frac{\mu_1}{e} + \frac{\mu_0}{1-e}\Big).
$$

Given $x$, $d - e$ has mean zero and variance $e(1-e)$. It is unrelated to the misses, which have mean zero whatever $d$ is. So the variances add.

**The floor.** Hahn proved the first claim in general [@hahn1998]. Here is the case that carries the idea: a few kinds of people and normal outcomes. Among the $n_x$ people of kind $x$, nothing beats the difference of two averages, with variance $\sigma_1^2/(n_x e) + \sigma_0^2/\big(n_x(1-e)\big)$. Weigh the kinds by their shares $n_x/n$, and these variances add up to the first part of $V/n$. The shares are themselves a draw, and their luck adds $\Var(\tau(x))/n$. Nowhere did it help to know $e$: within a kind you divide by the people you have.
:::

Hahn also found where knowledge does help. The chances carry information about the effect on the *treated*, because they say who the treated are.

## What no method can do

The bound has $e$ and $1-e$ in its denominators. When the two groups drift apart, the floor itself rises, and no estimator is clever enough to pass below it. If the chances come close enough to 0 or 1, the error need not even fall like $1/\sqrt n$. Khan and Tamer found cases where it falls as slowly as $n^{-1/4}$ [@khan2010].

More data about people makes this worse. The more you know, the better you can tell who was going to be treated. D'Amour and co-authors showed how demanding overlap becomes as the number of characteristics grows [@damour2021]. So a long form buys the first assumption and pays with the second.

What people do is to leave out the ends. For a wide range of cases, keeping chances between 0.1 and 0.9 is close to the most precise choice [@crump2009]. In the office this keeps 88 % of the people, and the standard error falls from 0.124 to 0.115. The effect falls as well, from 1.00 to 0.89.

::: pitfall The answer moved because the question did
Nothing went wrong. The people left out were mostly young, and the young gain the most. The new number is the effect for people whose case was open. Overlap weights, which count each person by $e(1-e)$, move the question in the same way without a hard edge [@li2018].
:::

::: practice What to write under the table
- "The estimate is for the 1,766 people whose chance of being sent lay between 0.1 and 0.9. Those left out are younger."
- Choose the cut before you see an outcome.
- If the people you care about have no counterpart, say that these data cannot answer.
- Two chances to be right are none against a reason nobody recorded. How strong such a reason would have to be is a question of its own: [What a control does](/lab/ordinary-least-squares/#ols-controls-strength).
:::

```python check
import numpy as np
assert round((2*1034*20 - 2*966*20)/2000, 2) == 1.36
assert 1034/2000 == 0.517 and round(0.883*2000) == 1766
def logit(Z, d):
    b = np.zeros(Z.shape[1])
    for _ in range(8):
        p = 1/(1 + np.exp(-Z @ b))
        b += np.linalg.solve((Z.T*(p*(1 - p))) @ Z, Z.T @ (d - p))
    return 1/(1 + np.exp(-Z @ b))
rng, n, S = np.random.default_rng(3), 2000, []
for _ in range(700):
    u, last, school = rng.uniform(-1, 1, n), *rng.normal(size=(2, n))
    c = 1/(1 + np.exp(-1.5*(3*u**2 - 1 - 0.5*u - 0.3*last)))
    d, gain = (rng.random(n) < c)*1.0, 1 - 1.5*u
    base = 20 - 5*u**2 + 2*last + school
    y = base + d*gain + 2*rng.normal(size=n)
    Z = np.column_stack([np.ones(n), u, last, school, u**2])
    e, t = logit(Z, d), d == 1
    fit = lambda g: Z @ np.linalg.lstsq(Z[g], y[g], rcond=None)[0]
    m1, m0 = fit(t), fit(~t)
    s = m1 - m0 + d*(y - m1)/e - (1 - d)*(y - m0)/(1 - e)
    best = gain + d*(y - base - gain)/c - (1 - d)*(y - base)/(1 - c)
    keep = (e > 0.1) & (e < 0.9)
    S.append([np.mean(d*y/c - (1 - d)*y/(1 - c)),
              np.mean(d*y/e - (1 - d)*y/(1 - e)),
              np.average(y[t], weights=1/e[t])
              - np.average(y[~t], weights=1/(1 - e[~t])),
              s.mean(), best.mean(), keep.mean(), s[keep].mean(),
              s[keep].std()/keep.sum()**0.5, best.std()/n**0.5,
              u[~keep].mean()])
S = np.array(S)
for k, told in enumerate((1.12, 0.49, 0.17, 0.12, 0.12)):
    assert abs(S[:, k].std() - told) < 0.12*told + 0.005, (k, S[:, k].std())
assert abs(S[:, 5].mean() - 0.883) < 0.004
assert abs(S[:, 6].mean() - 0.89) < 0.02 and abs(S[:, 7].mean() - 0.115) < 0.002
assert abs(S[:, 8].mean() - 0.124) < 0.002 and S[:, 9].mean() < -0.3
```

=== interactive | causalml-robust-whose | One file, four honest answers
skills: causalml.overlap, causalml.doubly-robust
minutes: 9
level: advanced
param: likely | Count a likely mother more | 0 to 1 by 0.25 | 0
param: unlikely | Count an unlikely mother more | 0 to 1 by 0.25 | 0

Module 2 found that mothers give [their marriage](/lab/causal-machine-learning/#causalml-orthogonal-marriage) a mark about a quarter lower, with everything else on the form held fixed. Of which women is that true?

Here are the same 6,366 women, with the years repaired. A small machine guesses from the form how likely each of them is to have a child. Then each gets her doubly robust score, once. One thing is left to choose: **whose scores to average**.

Each dot is a group of women with about the same chance. Its height is their average score, with a 95 % interval, and its size is their say. The line across is the answer, inside its own band.

With both sliders at 0 every woman counts once. Push the first to 1, and a woman counts by her chance of being a mother: the answer is for mothers. The second alone at 1 gives the women without children. Both at 1 give those whose case was open. Which of the four answers will be the surest, and which the least sure?

```python
import numpy as np
import pandas as pd
import matplotlib.pyplot as plt
import statsmodels.api as sm

likely, unlikely = {{likely}}, {{unlikely}}
d = sm.datasets.fair.load_pandas().data
mark = d["rate_marriage"].to_numpy(float)
child = (d["children"] > 0).to_numpy(float)
form = d[["age", "religious", "educ", "occupation", "occupation_husb"]]
# more than ten years was one box on the form
form = form.assign(years=np.minimum(d["yrs_married"], 13))
W = pd.get_dummies(form.astype(str)).to_numpy(float)

def mean_mark(W, t):
    # a shift for every box, all added up
    b = np.linalg.solve(W.T @ W + np.eye(W.shape[1]), W.T @ t)
    return lambda Z: Z @ b

def chance(W, t):
    # the same on the scale of a logit, by Newton's method
    b = np.zeros(W.shape[1])
    for _ in range(8):
        p = 1/(1 + np.exp(-W @ b))
        H = (W.T*(p*(1 - p))) @ W + np.eye(len(b))
        b += np.linalg.solve(H, W.T @ (t - p) - b)
    return lambda Z: 1/(1 + np.exp(-Z @ b))

n = len(mark)
fold = np.random.default_rng(0).permutation(n) % 5
e, m1, m0 = np.zeros((3, n))
for k in range(5):
    teach, judge = fold != k, fold == k
    e[judge] = chance(W[teach], child[teach])(W[judge])
    for guess, g in ((m1, 1), (m0, 0)):
        s = teach & (child == g)
        guess[judge] = mean_mark(W[s], mark[s])(W[judge])
score = (m1 - m0 + child*(mark - m1)/e
         - (1 - child)*(mark - m0)/(1 - e))

# whose scores count, and how much
say = e**likely*(1 - e)**unlikely
answer = say @ score/say.sum()
error = np.sqrt(say**2 @ (score - answer)**2)/say.sum()
print(f"gap in the mark {answer:+.2f}  (se {error:.2f})")
for who, g, p in (("mothers", 1, e), ("women without a child", 0, 1 - e)):
    w = (say/p)[child == g]
    print(f"{len(w):,} {who} speak like {w.sum()**2/(w @ w):,.0f}")

plt.figure(figsize=(6, 3.7))
plt.axhline(0, color="C3", ls=":")
plt.axhspan(answer - 1.96*error, answer + 1.96*error, color="C1",
            alpha=0.2, lw=0)
plt.axhline(answer, color="C1")
group = np.minimum((10*e).astype(int), 9)
for g in range(10):
    s = group == g
    x, y = e[s].mean(), score[s].mean()
    half = 1.96*score[s].std()/np.sqrt(s.sum())
    plt.plot([x, x], [y - half, y + half], color="C0", lw=1, alpha=0.5)
    plt.scatter(x, y, s=1500*say[s].sum()/say.sum(), color="C0")
plt.xlabel("chance of having a child, guessed from the form")
plt.ylabel("gap in the mark")
```

| Sliders | For whom | Gap in the mark (standard error) |
|---|---|---|
| 0 and 0 | all women | −0.15 (0.05) |
| 1 and 0 | mothers | −0.11 (0.08) |
| 0 and 1 | women without children | −0.21 (0.05) |
| 1 and 1 | women whose case was open | −0.23 (0.03) |

Four honest answers from one file. **The dots never moved. Only their say did.**

The last answer is the surest, because in the middle both sides have many voices. It is also the one that module 2 gave, without saying so. Its regression counts people by how open their case was.

Most readers want the second: what did children do to the marriages of those who have them? This file answers it worst. Of the 2,358 women with a chance above 0.9 only 88 have no child, and they must stand in for all the mothers there.

Do not make too much of the differences. They are one or two standard errors wide, and luck can do that. And all four answers rest on the first assumption of this module, that no hidden reason separates the two groups. No slider touches it.

```python check
told = {(0, 0): (-0.15, 0.05), (1, 0): (-0.11, 0.08),
        (0, 1): (-0.21, 0.05), (1, 1): (-0.23, 0.03)}
for (a, b), want in told.items():
    h = e**a*(1 - e)**b
    t = h @ score/h.sum()
    s = np.sqrt(h**2 @ (score - t)**2)/h.sum()
    assert (round(t, 2), round(s, 2)) == want, (a, b, t, s)
assert (group == 9).sum() == 2358 and (child[group == 9] == 0).sum() == 88
v = child - e
slope = (mark - e*m1 - (1 - e)*m0) @ v/(v @ v)
assert abs(slope + 0.23) < 0.01, slope
```

=== numeric | causalml-robust-voices | One person in ten
skills: causalml.overlap
minutes: 3
level: advanced

Ten people were treated. Nine had a chance of 0.5, and one had a chance of 0.02. You average their outcomes with weights of one over the chance, divided by the sum of the weights. What share of that average, in per cent, comes from the one person?

answer: 73.5
tol: 0.6
unit: %
hint: Write down each weight first. Nine of them are 2.
explain: The nine weigh 2 each, 18 together. The tenth weighs 50. So the share is 50/68, which is 73.5 %. If that person had a lucky year, the whole group did.

```python check
answer = 100*(1/0.02)/(9/0.5 + 1/0.02)
```

=== multi | causalml-robust-which | The pay model is badly wrong
skills: causalml.doubly-robust
minutes: 4
level: advanced

The chances of treatment are modelled correctly, the outcome is modelled badly. Overlap is good, and there is no hidden reason. Effects differ between people. Which of these are still centred on the average effect over everybody? Choose every one that is.

- [x] Weights of one over the estimated chance :: They never use the model of the outcome.
- [x] The doubly robust score :: The right chances put back whatever the outcome model missed.
- [ ] The average gap between the two predicted outcomes :: This is the outcome model and nothing else.
- [ ] The doubly robust score of people with chances between 0.1 and 0.9 :: It is centred on the effect for those people, which is another number when effects differ.
- [ ] A regression of the outcome on treatment and straight-line controls :: A regression is a model of the outcome as well, and here it is the wrong one.
hint: Ask two things of each. Does it use the outcome model? And whom does it average over?
explain: The first two rest on the chances. The third and the last rest on the outcome model. The fourth is right about a smaller group.

=== quiz | causalml-robust-question | A smaller standard error
skills: causalml.overlap
minutes: 3
level: advanced

With everybody in, the effect of a course is 1.00 (0.124). After leaving out chances below 0.1 and above 0.9, it is 0.89 (0.115). A colleague wants to print only the second number, "because it is more precise". What do you answer?

- [ ] Yes: between two estimates of one thing, take the one with the smaller error. :: That would be right if they estimated one thing. They do not.
- [x] It may be printed, if the table says whose effect it is. :: It is the effect for people whose case was open, not for everybody.
- [ ] No: leaving people out after a look at the data is always wrong. :: Leaving out by the chance of treatment uses no outcomes, and it is common practice.
- [ ] Print the average of the two, 0.95. :: That would be the effect for nobody in particular.
hint: Who was left out, and do they gain as much as the rest?
explain: The cut changes the group and so the question. A more precise answer to another question is fine as long as the reader is told.

=== case | causalml-robust-visits | Nurses at the door
skills: causalml.overlap, causalml.doubly-robust
minutes: 8
level: advanced

A hospital sends nurses to visit some patients after they go home. An analyst has 6,000 patients and forty facts about each. She fits forests for both models and reports the doubly robust answer: "Visits cut the days back in hospital within half a year by 1.4 (0.5)."

| Chance of a visit | Visited | Not visited |
|---|---|---|
| below 0.2 | 140 | 1,960 |
| 0.2 to 0.8 | 1,050 | 1,150 |
| above 0.8 | 1,680 | 20 |

step: What do you doubt first?
- [ ] The first row, because only 140 patients were visited. :: They stand in for 2,100, fifteen each. That is thin, but it can be done.
- [x] The last row, where twenty patients stand in for 1,700. :: Each of them speaks for 85, and nobody knows why just these twenty went without.
- [ ] The method, because forests cannot give standard errors. :: The error comes from the spread of the scores, whatever learner made the guesses.
explain: The score cannot invent the missing people. It lets twenty of them speak very loudly.

step: She repeats the analysis for the middle row alone and finds −0.6 (0.3). What may she write?
- [ ] Visits cut the days by 1.4, and by 0.6 in the middle group. :: The first half of the sentence still rests on the twenty.
- [ ] Visits work less well than the first analysis said. :: The two numbers speak about different patients, so neither corrects the other.
- [x] For patients whose case was open, visits cut the days by 0.6. For those who are nearly always visited, the file cannot say. :: Both halves can be checked in the table.
explain: The middle row is a real comparison: 1,050 against 1,150. The honest report names its patients.

step: The forty facts leave out the days in hospital in the half year *before*. She runs the same code on them. It says −0.5 (0.2). What now?
- [ ] The visits also prevented earlier stays, which supports the finding. :: A visit cannot change what happened before it.
- [ ] Nothing, since the past is not the outcome of interest. :: It is the one outcome whose true effect is known, and it is zero.
- [x] Visited patients were less ill already. The −0.6 may be no effect at all. :: The forty facts miss something, and nearly the whole finding was there before the nurses came.
explain: A placebo outcome tests the assumption that no picture of overlap can show. Here it fails. The earlier days belong among the facts, and then another placebo has to pass.

```python check
visited, others = [140, 1050, 1680], [1960, 1150, 20]
assert sum(visited) + sum(others) == 6000
assert (140 + 1960)/140 == 15 and (1680 + 20)/20 == 85
```
