---
course: did
module: did-idea
title: 1 · The DiD idea
summary: Nobody sees what would have happened without the law. Difference in differences borrows it from somebody else's change.
---

=== read | did-idea-01 | The column nobody has
skills: did.counterfactual-trend
minutes: 8
level: core
figure: did/law

Region A lets its shops open on Sundays. Forty shops there employed 20.9 people each on average before the law. In the year and a half after it they employed 25.7. What did the law do?

"It added 4.8 jobs a shop," says the minister. "It added 7.8," says a newspaper: shops in region B, which passed no law, employed only 17.9. Both have done honest arithmetic. Both are wrong, and it is worth knowing by how much and why.

Look at one shop. It has two numbers for the same day: the staff it employs with the law, and the staff it would have employed without it. You see the first. The second never happens.

| A shop in region A, today | Staff |
|---|---|
| with the law, seen | 27 |
| without the law, never seen | ? |
| what the law did here | 27 − ? |

The question mark is the whole subject of causal inference. No larger sample fills it, and no better survey.

::: statement Potential outcomes and the ATT
For each unit $i$ let $y_i(1)$ be the outcome with the treatment and $y_i(0)$ the outcome without it, at the same moment. These are its **potential outcomes**. Let $d_i = 1$ for treated units and $d_i = 0$ for the others. What you observe is

$$
y_i = d_i\,y_i(1) + (1 - d_i)\,y_i(0).
$$

The effect on unit $i$ is $\tau_i = y_i(1) - y_i(0)$. The **average treatment effect on the treated** is

$$ {#eq:att}
\text{ATT} = \E[\,y_i(1) - y_i(0) \mid d_i = 1\,].
$$

Writing two numbers a unit assumes that there is one version of the treatment, and that nobody's outcome depends on who else is treated.
:::

Neyman described a field trial in this way in 1923 [@neyman1990]. Rubin carried the idea over to data that nobody had randomised [@rubin1974], and Holland built his essay on statistics and cause on it [@holland1986]. Its use is to say what a comparison leaves out.

## What the two simple answers contain

This world is simulated, so the missing column is known to whoever built it. Without the law, region A's shops would have averaged 23.23 people. The law added 2.48.

| Comparison | It says | The law | Something else |
|---|---|---|---|
| A after, less A before | 4.83 | 2.48 | 2.35: A was growing anyway |
| A after, less B after | 7.78 | 2.48 | 5.30: A's shops were larger anyway |

::: statement Every simple comparison is the ATT plus something
Compare the treated with themselves earlier, or with others now. If the past did not feel the coming treatment, then

$$
\begin{aligned}
\text{after} - \text{before} &= \text{ATT} + \text{their change without it},\\
\text{treated} - \text{others} &= \text{ATT} + \text{the gap without it}.
\end{aligned}
$$

Here "it" is the treatment. The second extra is $\E[y_i(0) \mid d_i = 1] - \E[y_i(0) \mid d_i = 0]$. It is called **selection bias**.
:::

::: proof Add and subtract the missing column
Take the second line. The treated show $y_i(1)$ and the others $y_i(0)$, so the comparison is

$$
\E[y_i(1) \mid d_i = 1] - \E[y_i(0) \mid d_i = 0].
$$

Add and subtract $\E[y_i(0) \mid d_i = 1]$, the average nobody sees. The first pair becomes the ATT by [eq:att]. The second pair is the gap that would be there without any treatment.

The first line is the same step. The treated before the law show $y_i(0)$ of that earlier date. Subtract it from $\E[y_i(1) \mid d_i = 1]$, then add and subtract $\E[y_i(0) \mid d_i = 1]$ of today. What is left beside the ATT is the change of $y_i(0)$ from then to now.
:::

Neither extra goes away with more shops. They are not noise. They are answers to other questions.

::: pitfall An effect on whom?
The ATT is about the shops that got the law. Region A may have asked for Sundays because its coast is full of visitors at weekends. In the hills of region B the same law could do nothing. The average over everybody, treated or not, is called the average treatment effect, or ATE. This course does not find it unless more is assumed.
:::

::: practice Before any regression
- Write the missing column in words: "the staff of these forty shops, this winter, had they stayed closed on Sundays".
- Say for whom the effect is meant, and at what date.
- Ask who else the law touches. If region B's customers now shop in A on Sundays, B's shops no longer show life without the law.
:::

```python check
import numpy as np
A = np.array([19.7475, 20.8375, 19.98, 21.41, 21.955, 21.34,
              23.065, 25.075, 24.9325, 26.5725, 27.6175, 27.0075])
B = np.array([14.485, 15.6975, 15.235, 16.1, 16.91, 16.27,
              16.6275, 17.71, 17.3425, 18.265, 19.195, 18.435])
law = np.mean([1.1, 1.9, 2.5, 2.9, 3.2, 3.3])
a0, a1, b0, b1 = A[:6].mean(), A[6:].mean(), B[:6].mean(), B[6:].mean()
assert np.allclose(np.round([a0, a1, b1], 1), [20.9, 25.7, 17.9])
assert round(a1 - a0, 2) == 4.83 and round(a1 - b1, 2) == 7.78
assert round(law, 2) == 2.48 and round(a1 - law, 2) == 23.23
assert round(a1 - law - a0, 2) == 2.35 and round(a1 - law - b1, 2) == 5.30
```

=== read | did-idea-02 | Borrow somebody else's change
skills: did.two-by-two-did, did.counterfactual-trend
minutes: 9
level: core
figure: did/path

You cannot see how region A's shops would have grown without the law. You can see how region B's shops did grow. They gained 2.1 people each. Suppose A would have gained the same. Then 2.1 of A's 4.8 was coming anyway, and the law did the rest: 2.7.

That is difference in differences, all of it. A number you cannot see is replaced by one you can. The levels do not matter: A's shops were larger before and stay larger. Only the change is borrowed.

Count the other way and the answer is the same. The gap between the regions was 5.1 people before the law and 7.8 after it. It grew by 2.7.

::: statement What makes the borrowed change the right one
Two groups are seen before and after, and only the group with $d_i = 1$ is treated, in between. Let $\Delta y_i$ be the change of unit $i$, and $\Delta y_i(0)$ the change it would have had with no treatment. Assume

1. **no anticipation**: the outcome before does not yet feel the treatment;
2. **no spillovers**: the other group's outcomes are what they would be without it;
3. **parallel trends**: $\E[\Delta y_i(0) \mid d_i = 1] = \E[\Delta y_i(0) \mid d_i = 0]$.

Then

$$ {#eq:did}
\text{ATT} = \E[\Delta y_i \mid d_i = 1] - \E[\Delta y_i \mid d_i = 0].
$$

Put sample averages in place of the expectations and you have the estimator.
:::

::: proof Four averages, one of them borrowed
Write $y_i(1)$ and $y_i(0)$ for the outcomes after the treatment date. Nobody anticipates, so the treated group's outcome before is the one it would have had anyway. Its change is

$$
\begin{aligned}
\Delta y_i &= y_i(1) - y_{i,\text{before}}\\
&= [\,y_i(1) - y_i(0)\,] + [\,y_i(0) - y_{i,\text{before}}\,].
\end{aligned}
$$

The first bracket averages to the ATT over the treated. The second is $\Delta y_i(0)$. So

$$
\E[\Delta y_i \mid d_i = 1] = \text{ATT} + \E[\Delta y_i(0) \mid d_i = 1].
$$

There are no spillovers, so the other group's change is $\E[\Delta y_i(0) \mid d_i = 0]$. Subtract it:

$$
\text{ATT} + \E[\Delta y_i(0) \mid d_i = 1] - \E[\Delta y_i(0) \mid d_i = 0].
$$

With parallel trends the last two terms are equal, and the ATT stands alone.
:::

The last line also shows what happens when trends are not parallel. Whatever A would have gained beyond B, without any law, goes into the estimate one for one. Take hold of the dashed path in the picture and bend it upwards. The law's effect shrinks, and nothing in the data objects. Once the path ends 4.6 higher, the law has done nothing.

::: example London's water, 1849 and 1854
In 1849 two companies sold Thames water taken downstream of the city's sewers. In 1852 one of them, Lambeth, moved its intake upstream. The other, Southwark and Vauxhall, stayed where it was. In 1854 cholera came back, and John Snow collected the deaths. Here they are per 100,000 people, for the districts that only one company served, as Caniglia and Murray reprint them [@caniglia2020]:

| Water company | 1849 | 1854 | Change |
|---|---|---|---|
| Lambeth, moved upstream | 847 | 193 | −654 |
| Southwark and Vauxhall, stayed | 1,349 | 1,466 | +117 |
| Difference in differences | | | −771 |

Had Lambeth's change been that of its rival, about 964 in 100,000 would have died. 193 did.

Why should the rival's change have been Lambeth's? Until 1852 the two sold nearly the same water. In many streets they also served neighbouring houses, so that street and income could hardly explain a difference. But this table leaves those streets out. Its districts had one company each, and Lambeth's held 19,133 people, with 162 deaths and then 37. The number comes from the table. The reason to believe it comes from outside.
:::

::: pitfall The effect can be made by the other group
In 1992 New Jersey raised its minimum wage and Pennsylvania did not. Fast-food restaurants in New Jersey went from 20.44 to 21.03 full-time posts, with two half-time posts counted as one. That is a rise of 0.59. In eastern Pennsylvania they went from 23.33 to 21.17, a fall of 2.16 [@card1994]. The difference in differences is +2.75, and nearly four fifths of it is Pennsylvania's fall. So the question is not whether New Jersey rose. It is whether New Jersey would have fallen.
:::

::: practice Say the borrowed change aloud
- Print the four averages before their difference. A reader must see whose change made it.
- Write the sentence the design rests on: "Without the law, staff in A's shops would have risen by 2.1, as in B."
- Give it to somebody who knows both regions, and ask what would make it false.
:::

```python check
import numpy as np
A = np.array([19.7475, 20.8375, 19.98, 21.41, 21.955, 21.34,
              23.065, 25.075, 24.9325, 26.5725, 27.6175, 27.0075])
B = np.array([14.485, 15.6975, 15.235, 16.1, 16.91, 16.27,
              16.6275, 17.71, 17.3425, 18.265, 19.195, 18.435])
a, b = A[6:].mean() - A[:6].mean(), B[6:].mean() - B[:6].mean()
assert round(b, 1) == 2.1 and round(a, 1) == 4.8 and round(a - b, 1) == 2.7
gap = [A[:6].mean() - B[:6].mean(), A[6:].mean() - B[6:].mean()]
assert np.allclose(np.round(gap, 1), [5.1, 7.8])
# the picture bends the path by its last quarter, in a straight line
bent = 4.6*np.arange(1, 7)/6
assert abs((A[6:] - (B[6:] + gap[0] + bent)).mean()) < 0.01
assert 193 - 847 == -654 and 1466 - 1349 == 117 and -654 - 117 == -771
assert 847 + 117 == 964
people = np.array([19133, 19133, 167654, 167654])
rate = np.array([162, 37, 2261, 2458])/people*1e5
assert np.allclose(np.round(rate), [847, 193, 1349, 1466])
nj, pa = 21.03 - 20.44, 21.17 - 23.33
assert round(nj, 2) == 0.59 and round(pa, 2) == -2.16
assert round(nj - pa, 2) == 2.75 and 0.77 < 2.16/2.75 < 0.80
```

=== code | did-idea-03 | Fill in the missing path
skills: did.two-by-two-did
minutes: 9
level: core

Here are the two regions of the picture, quarter by quarter. The law begins in quarter 7. Compute all three answers and draw the path that region A never walked. Which of the three do you expect closest to the truth, and on which side of it?

```python
import numpy as np
import matplotlib.pyplot as plt

# Average staff of forty simulated shops in each region.
A = np.array([19.75, 20.84, 19.98, 21.41, 21.96, 21.34,
              23.07, 25.08, 24.93, 26.57, 27.62, 27.01])
B = np.array([14.49, 15.70, 15.24, 16.10, 16.91, 16.27,
              16.63, 17.71, 17.34, 18.27, 19.20, 18.44])
# What the law truly added in each quarter after it began.
added = np.array([1.1, 1.9, 2.5, 2.9, 3.2, 3.3])

quarter = np.arange(1, 13)
before, after = quarter <= 6, quarter > 6
a0, a1 = A[before].mean(), A[after].mean()
b0, b1 = B[before].mean(), B[after].mean()

print(f"the truth                {added.mean():.2f}")
print(f"A after less A before    {a1 - a0:.2f}")
print(f"A after less B after     {a1 - b1:.2f}")
print(f"difference in differences {(a1 - a0) - (b1 - b0):.2f}")

# A without the law, if it had kept its distance from B.
borrowed = B + (a0 - b0)
missing = A[after] - added
print(f"borrowed path misses the true one by "
      f"{abs(borrowed[after] - missing).max():.2f} at most")

plt.figure(figsize=(6, 3.7))
plt.plot(quarter, A, color="C0", lw=2.4)
plt.plot(quarter, B, color="C0", lw=1.2)
plt.plot(quarter, borrowed, "--", color="C1",
         label="A without the law, borrowed")
plt.plot(quarter[after], missing, "o", color="C3", label="the true one")
plt.axvline(6.5, color="C3", lw=0.8)
plt.text(12.2, A[-1], "A", color="C0", va="center")
plt.text(12.2, B[-1], "B", color="C0", va="center")
plt.xlabel("quarter")
plt.ylabel("staff a shop")
plt.legend()
```

Two answers miss by more than 2 and by more than 5 people. The third misses by 0.2, and that miss is noise. The dashed line is not data. It is B's path, lifted by the old gap, and the dots show that here it was a good loan.

Change `added` and nothing moves except the truth. The estimate never knew it. Now raise A alone by 1 in quarters 7 to 12, as if a new motorway had opened there. The estimate rises by 1 and still calls it the law.

```python check
assert round(added.mean(), 2) == 2.48
assert 2 < a1 - a0 - added.mean() < 3 and 5 < a1 - b1 - added.mean() < 6
assert abs((a1 - a0) - (b1 - b0) - added.mean() - 0.2) < 0.05
```

=== interactive | did-idea-04 | Three answers, four sliders
skills: did.two-by-two-did
minutes: 7
level: core
param: law | What the law adds in A | −4 to 6 by 0.5 | 2.5
param: both | What both regions gain anyway | −4 to 6 by 0.5 | 2
param: gap | How much larger A's shops were | 0 to 10 by 0.5 | 5
param: alone | What A alone gains anyway | −3 to 3 by 0.5 | 0

Three of these sliders leave the difference in differences on the truth. One does not, and no table of averages will tell you that it moved. Find it, and say which assumption it breaks.

```python
import numpy as np
import matplotlib.pyplot as plt

rng = np.random.default_rng(4)
law, both, gap, alone = {{law}}, {{both}}, {{gap}}, {{alone}}
shops = 200

# Every shop keeps its own size; each visit adds a little noise.
size_a = 15 + gap + rng.normal(0, 1.5, shops)
size_b = 15 + rng.normal(0, 1.5, shops)
seen = lambda size: size + rng.normal(0, 1, shops)
a0, a1 = seen(size_a), seen(size_a + both + alone + law)
b0, b1 = seen(size_b), seen(size_b + both)

answers = {
    "A after less\nA before": a1.mean() - a0.mean(),
    "A after less\nB after": a1.mean() - b1.mean(),
    "difference in\ndifferences": (a1 - a0).mean() - (b1 - b0).mean(),
}
plt.figure(figsize=(6, 3.7))
plt.axvline(law, color="C3", ls=":")
for row, (name, value) in enumerate(answers.items()):
    plt.plot([law, value], [-row, -row], color="C2", lw=2)
    plt.plot(value, -row, "o", color="C1", ms=9)
    side = 1 if value >= law else -1
    plt.text(value + 0.6*side, -row + 0.17,
             f"{value:.1f}".replace("-", "−"),
             ha="left" if side > 0 else "right")
plt.yticks([0, -1, -2], list(answers))
plt.ylim(-2.5, 0.75)
plt.xlim(-16, 24)
plt.xlabel("extra staff a shop; dotted: what the law added")
did = answers["difference in\ndifferences"]
print(f"the law added {law:.1f}, the difference in differences says "
      f"{did:.1f}")
```

The slider that fools it is the last. A gain that belongs to region A alone, on the day of the law, looks exactly like the law. That is parallel trends broken, and it is an assumption about a world nobody visited.

=== quiz | did-idea-05 | Everybody gained five
skills: did.counterfactual-trend
minutes: 3
level: core

A mild winter fills the shops of both regions. Everywhere staff rises by 5 in the very quarter the Sunday law begins in A. Which estimate of the law does the winter spoil?

- [x] A after less A before :: The winter's 5 stand in A's change, and nothing takes them out.
- [ ] A after less B after :: The winter lifts both sides of this comparison, so it cancels. Its own fault is the old gap in size.
- [ ] The difference in differences :: B's change contains the same 5, and it is subtracted.
- [ ] All three, because no quarter like this one can be used :: A shock that both regions share leaves two of the three alone.
hint: Write + 5 on every average it touches, then take the differences.
explain: A shock in common sits in A's change and in B's change alike. Subtracting one from the other removes it. The danger is a shock that visits one region only.

=== fillblank | did-idea-06 | The number that never happens
skills: did.counterfactual-trend
minutes: 2
level: core

The staff that region A's shops would employ today, had the Sunday law never passed, is their ___ outcome.

accept: counterfactual | counter-factual | counter factual | untreated | untreated potential | potential
hint: It runs counter to the facts.
explain: It is as definite as the staff you can count, and nobody can count it. Region B's change is only a stand-in for it. Whether the stand-in is a good one is the subject of [module 3](/lab/difference-in-differences/#did-parallel-trends-01).
