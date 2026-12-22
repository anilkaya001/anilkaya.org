---
course: iv2sls
module: iv2sls-late
title: 6 · Whose effect is it?
summary: An instrument answers for the people it moves. Who they are, and what they say about everybody else.
---

=== read | iv2sls-late-four | Two fair lotteries, two answers
skills: iv2sls.compliers
minutes: 12
level: advanced

Two towns offer the same college course. Neither can pay for everyone, so each town holds a lottery among its applicants. Town A finds that the course adds 0.70 to monthly pay, in thousands. Town B finds 0.25.

Both lotteries were fair, both samples are huge, and it is the same course. Which town made a mistake?

Neither did. Look at what the two draws set in motion.

| | A, lost | A, won | B, lost | B, won |
|---|---|---|---|---|
| Took the course | 10 % | 30 % | 50 % | 80 % |
| Mean pay | 3.085 | 3.225 | 3.325 | 3.400 |

In town A winning brought in one person in five and raised mean pay by 0.140. That is 0.140/0.20 = 0.70 for each person it brought in. In town B it is 0.075/0.30 = 0.25.

The towns are simulated, and there is only one difference between them. Put the applicants in a line, from keen to reluctant. In town A few go without help, so the lottery reached keen people. In town B half of them went anyway, so it reached people further down the line. In this world the reluctant gain less.

## Four kinds of people

Write $z_i = 1$ when person $i$ wins and $d_i = 1$ when they take the course. Before the draw they carry two answers: $d_i(1)$, what they do if they win, and $d_i(0)$, what they do if they lose. You will see only one of them, as with [potential outcomes](/lab/difference-in-differences/#did-idea-01).

| | Goes after a loss | Stays after a loss |
|---|---|---|
| Goes after a win | always-taker | **complier** |
| Stays after a win | defier | never-taker |

The names come from Angrist, Imbens and Rubin [@angrist1996]. An always-taker is in the course on both sides of the draw. A never-taker is outside it on both sides. On average they add the same pay to winners and to losers, so the comparison cancels them. What is left comes from the compliers.

::: statement The local average treatment effect
Let $y_i(1)$ and $y_i(0)$ be pay with and without the course. Assume four things.

1. **Luck.** The draw is random: $z_i$ is independent of $y_i(1)$, $y_i(0)$, $d_i(1)$ and $d_i(0)$ together.
2. **One road.** Winning touches pay only through the course, and only the winner's own.
3. **A push.** Winning moves somebody: $\E[d_i(1) - d_i(0)] > 0$.
4. **No defiers.** $d_i(1) \ge d_i(0)$ for everyone.

Then the ratio of the two differences is an average gain, and it is known whose:

$$ {#eq:late}
\begin{aligned}
&\frac{\E[y_i \mid z_i = 1] - \E[y_i \mid z_i = 0]}{\E[d_i \mid z_i = 1] - \E[d_i \mid z_i = 0]} \\[4pt]
&\qquad = \E\big[\,y_i(1) - y_i(0) \mid \text{complier}\,\big].
\end{aligned}
$$
:::

Imbens and Angrist proved it in 1994 and called the right side the local average treatment effect, LATE [@imbens1994]. The left side is 2SLS with one instrument that is 0 or 1.

::: proof Why only the compliers are left
There is one road. So pay is $y_i = y_i(0) + d_i\,\tau_i$ with the gain $\tau_i = y_i(1) - y_i(0)$, whatever the draw. The draw was luck. So looking at winners changes nothing about who they are, and only selects their answer $d_i(1)$. That gives

$$
\begin{aligned}
\E[y_i \mid z_i = 1] &= \E[y_i(0)] + \E[d_i(1)\,\tau_i], \\
\E[y_i \mid z_i = 0] &= \E[y_i(0)] + \E[d_i(0)\,\tau_i].
\end{aligned}
$$

Subtract. What remains is $\E[(d_i(1) - d_i(0))\,\tau_i]$. The bracket is 1 for a complier and 0 for always-takers and never-takers. Without defiers it is never −1. The difference is therefore $\P(\text{complier})\cdot\E[\tau_i \mid \text{complier}]$.

The same steps with $d_i$ in place of $y_i$ give $\P(\text{complier})$ for the denominator. The push keeps it above zero. Divide.
:::

::: pitfall What a few defiers cost
Suppose some people do the opposite of what the draw suggests. Let $\pi_c, \pi_d$ be the shares of compliers and defiers, and $\tau_c, \tau_d$ their gains. The ratio becomes $(\pi_c\tau_c - \pi_d\tau_d)/(\pi_c - \pi_d)$.

Take 20 % compliers who gain 0.3 and 10 % defiers who gain 0.8. The ratio is (0.06 − 0.08)/0.10 = −0.2. Everybody gains, and the study reports a loss. No first-stage statistic sees it. "No defiers" is a claim about behaviour, and you defend it with behaviour: why would winning a place keep anyone away?
:::

::: practice How to write it down
- Put the group into the sentence with the number: "For the 20 % of applicants whom the offer moved, the course adds 0.70."
- Print the first stage as a share of people, and not only as an $F$.
- If nobody can take part without winning, there are no always-takers. Then everyone who took part is a complier, and LATE is the effect on those treated.
:::

::: aside Years instead of yes or no
School comes in years, and winning may carry one person over one year and another over three. If nobody gets less school by winning, the ratio is an average over single steps, from year $j-1$ to year $j$. Each step counts by the share of people whom winning took across it:

$$
\begin{aligned}
&\P\big(x_i(1) \ge j > x_i(0)\big) \\
&\qquad = \P(x_i \ge j \mid z_i = 1) - \P(x_i \ge j \mid z_i = 0).
\end{aligned}
$$

The right side can be seen. Draw the distribution of school for winners and for losers. The gap between them shows which years your answer is about. Angrist and Imbens proved it in 1995 [@angrist1995].
:::

This also settles an old puzzle. Two innocent instruments may give two answers, and [a test that they agree](/lab/instrumental-variables-2sls/#iv2sls-diagnostics-02) can reject them both.

```python check
import numpy as np
mean = lambda p: 3.0 + 0.9*p - p**2/2
A, B = (mean(.1), mean(.3)), (mean(.5), mean(.8))
assert np.allclose([*A, *B], [3.085, 3.225, 3.325, 3.400])
assert np.isclose((A[1] - A[0])/.2, 0.70)
assert np.isclose((B[1] - B[0])/.3, 0.25)
assert np.isclose((.2*.3 - .1*.8)/(.2 - .1), -0.2)
rng = np.random.default_rng(16)
n = 400_000
u, z = rng.random(n), rng.random(n) < .5
for p0, p1, late in [(.1, .3, .70), (.5, .8, .25)]:
    d = u <= np.where(z, p1, p0)
    y = 3.4 - .8*u + (.9 - u)*d + .6*rng.normal(size=n)
    wald = (y[z].mean() - y[~z].mean())/(d[z].mean() - d[~z].mean())
    assert abs(wald - late) < .05, wald
# school in years: every step weighs by the people taken across it
low = rng.integers(0, 4, n)
high = low + rng.integers(0, 3, n)*(rng.random(n) < .6)
step = rng.normal(size=(n, 6)) + .3*low[:, None] + np.array([.5, .1, .9, .2, .4, .3])
x = np.where(z, high, low)
y = (step*(np.arange(1, 7) <= x[:, None])).sum(1) + rng.normal(size=n)
wald = (y[z].mean() - y[~z].mean())/(x[z].mean() - x[~z].mean())
j = np.arange(1, 7)
over = (high[:, None] >= j) & (low[:, None] < j)
crossed = [(x[z] >= k).mean() - (x[~z] >= k).mean() for k in j]
assert np.allclose(crossed, over.mean(0), atol=.006)
right = (step*over).sum()/over.sum()
assert abs(wald - right) < .04, (wald, right)
```

=== interactive | iv2sls-late-dial | Move the window
skills: iv2sls.marginal-effects
minutes: 7
level: advanced
param: before | Share who go without winning | 0 to 0.9 by 0.05 | 0.1
param: after | Share who go when they win | 0.05 to 1 by 0.05 | 0.3
param: fall | How fast the gain falls with reluctance | 0 to 2 by 0.1 | 1

Line the applicants up from the keenest, at 0, to the most reluctant, at 1. The sloping line is what each of them would gain. The lottery brings in the people between the two shares, and 2SLS reports their average.

First say what happens if the same window slides to the right. Then set the fall to 0: when does it stop mattering whom you ask?

```python
import numpy as np
import matplotlib.pyplot as plt

before, after, fall = {{before}}, {{after}}, {{fall}}
p0, p1 = min(before, after), max(before, after)
rng = np.random.default_rng(10)
n = 100_000

place = rng.random(n)
gain = 0.9 - fall*place
won = rng.random(n) < 0.5
goes = place <= np.where(won, p1, p0)
pay = 3.4 - 0.8*place + gain*goes + 0.3*rng.normal(size=n)

line = np.linspace(0, 1, 101)
plt.figure(figsize=(6, 3.7))
plt.plot(line, 0.9 - fall*line, color="C0", label="gain of each person")
plt.axhline(gain.mean(), color="C3", ls=":", label="everybody's average")
plt.axhline(0, color="C3", lw=.8)
plt.xlabel("place in the line, from keen to reluctant")
plt.ylabel("gain in pay from the course")

moved = goes[won].mean() - goes[~won].mean()
if p1 - p0 < 0.01:
    print("Winning moves nobody. There is no one to average over.")
else:
    late = (pay[won].mean() - pay[~won].mean())/moved
    people = (line >= p0 - 1e-9) & (line <= p1 + 1e-9)
    plt.fill_between(line[people], 0.9 - fall*line[people],
                     color="C1", alpha=.3)
    plt.plot([p0, p1], [late, late], color="C1", lw=3, label="2SLS")
    print(f"the lottery moves {moved:.0%} of the applicants")
    print(f"2SLS says {late:z.2f}")
    print(f"the average gain of everybody is {gain.mean():z.2f}")
plt.legend()
```

Slide the window a tenth to the right, and the answer falls by 0.10, as the line does. From 0.50 to 0.80 you stand in town B, and read 0.25. Only a flat line makes the answer the same for every window. Then one effect holds for all, and "whose effect" is an idle question. The steeper the line, the more a study says about its own window and the less about any other.

```python check
def window(p0, p1):
    goes = place <= np.where(won, p1, p0)
    pay = 3.4 - 0.8*place + gain*goes
    moved = goes[won].mean() - goes[~won].mean()
    return (pay[won].mean() - pay[~won].mean())/moved
assert round(late, 2) == 0.70
assert abs(window(.1, .3) - window(.2, .4) - 0.10) < 0.01
assert abs(window(.5, .8) - 0.25) < 0.01
```

=== read | iv2sls-late-who | Describe people you cannot name
skills: iv2sls.compliers
minutes: 9
level: advanced

The mayor of town A likes her result and asks who these people are. You cannot say. Not one complier can be pointed at. A winner who took the course may be a complier, or someone who would have gone anyway.

And yet you can tell the mayor what share of the compliers have a parent with a degree.

## Two groups you can name

If there are no defiers, two cells of the table are pure. A loser who went is an always-taker. A winner who stayed is a never-taker. The other two cells are mixtures. Because the draw is fair, each kind has the same share among winners and among losers. So subtract.

| Town A | Share | A parent has a degree |
|---|---|---|
| Losers who went: always-takers | 10 % | 70 % |
| Winners who went: always-takers and compliers | 30 % | 50 % |
| **Compliers**, by subtraction | 20 % | **40 %** |
| Winners who stayed: never-takers | 70 % | 30 % |

The third row is (0.30 · 50 % − 0.10 · 70 %)/0.20. Had you described the winners who went, you would have told the mayor 50 %. That number is partly about people who did not need her lottery.

The subtraction has a general form, for any trait and any model. Count everybody as 1. Then take the always-takers off. You see them only among losers who went, so each of those stands for $1/(1 - p)$ people, where $p$ is the chance of winning. Take the never-takers off through winners who stayed, each of them for $1/p$.

::: statement Abadie's weights
Let $w_i$ be what is known of person $i$ before the draw. Let $p(w_i)$ be the chance of winning that goes with it, strictly between 0 and 1. Let the four assumptions hold among people with the same $w$. Give every person the weight

$$ {#eq:kappa}
\kappa_i = 1 - \frac{d_i\,(1 - z_i)}{1 - p(w_i)} - \frac{(1 - d_i)\,z_i}{p(w_i)}.
$$

Then $\E[\kappa_i]$ is the share of compliers, and for any function $g$ of pay, treatment and traits

$$
\E[\,g(y_i, d_i, w_i) \mid \text{complier}\,] = \frac{\E[\kappa_i\, g(y_i, d_i, w_i)]}{\E[\kappa_i]}.
$$
:::

So a mean, a regression or a histogram for the compliers alone is the ordinary one with these weights [@abadie2003].

::: proof Three kinds, three lines
Fix a person's kind and traits, and average over the draw.

- An always-taker has $d = 1$, so $\kappa = 1 - (1 - z)/(1 - p)$. The average of $1 - z$ is $1 - p$, so $\kappa$ averages to 0.
- A never-taker has $d = 0$, so $\kappa = 1 - z/p$. The average of $z$ is $p$, so $\kappa$ averages to 0.
- A complier has $d = z$. Both products $d(1 - z)$ and $(1 - d)z$ are 0, so $\kappa = 1$, always.

For the first two kinds $y$, $d$ and $w$ do not depend on the draw, so $g$ is a constant while $\kappa$ averages to 0. Their part of $\E[\kappa g]$ vanishes. What is left is $g$ summed over compliers. With $g = 1$ it counts them.
:::

::: pitfall A weight is not a probability
With a fair coin, an always-taker who lost has $\kappa = 1 - 1/0.5 = -1$. Nobody is minus one complier. The weights are right on average and silent about any single person. When $p(w)$ comes near 0 or 1, a handful of rows with huge weights carries the whole answer.
:::

## A test you get for free

The same subtraction gives the compliers' pay with the course and without it, bracket by bracket. A share of people cannot be negative. But the arithmetic may say that minus 3 % of the compliers earn between 2.0 and 2.5. If luck cannot explain it, one of the four assumptions is false.

Kitagawa turned this into a test. For a yes-or-no treatment he showed that it is the strongest thing the data can say about these assumptions [@kitagawa2015]. It can catch a guilty design. It cannot acquit one.

::: practice The table to print
- For each trait give four columns: all applicants, compliers, always-takers, never-takers.
- Say in words how the compliers differ from the people your policy would reach.
- Get standard errors by [resampling people](/lab/statistical-foundations-simulation-asymptotics/#foundations-simulation-bootstrap-guide) and repeating the whole subtraction.
:::

```python check
import numpy as np
assert np.isclose((.30*.50 - .10*.70)/.20, 0.40)
assert np.isclose(1 - 1/0.5, -1)
rng = np.random.default_rng(17)
n = 400_000
w = rng.random(n) < .4
p = np.where(w, .7, .3)
z = rng.random(n) < p
u = rng.random(n)
low, high = np.where(w, .3, .1), np.where(w, .5, .4)
d = u <= np.where(z, high, low)
kappa = 1 - d*(1 - z)/(1 - p) - (1 - d)*z/p
c = (u > low) & (u <= high)
assert abs(kappa.mean() - c.mean()) < .005
assert abs((kappa*w).mean()/kappa.mean() - w[c].mean()) < .01
```

=== codechallenge | iv2sls-late-describe | Who said yes because they won?
skills: iv2sls.compliers
minutes: 13
level: advanced

Eight thousand people applied and half of them won. You have `won`, `went`, `pay` and `degree`, which is 1 when a parent has a degree. Nobody goes because of losing. Compute three numbers.

`share`: the share of applicants whom winning moved. `late`: what the course adds to their pay. `parents`: the share of them with a parent who has a degree.

```python starter
import numpy as np

rng = np.random.default_rng(21)
n = 8000
degree = (rng.random(n) < 0.36).astype(float)
place = rng.beta(np.where(degree == 1, 1.0, 1.7), 1.0)
won = rng.random(n) < 0.5
went = place <= np.where(won, 0.45, 0.20)
pay = 3.2 + 0.5*degree + (0.9 - place)*went + 0.6*rng.normal(size=n)

share = ...
late = ...
parents = ...
```

```python tests
a, b = went[won].mean(), went[~won].mean()
assert np.isclose(share, a - b), "share: went, winners minus losers"
right = (pay[won].mean() - pay[~won].mean())/(a - b)
assert np.isclose(late, right), "late: the gap in pay over the share"
mixed = degree[won & went].mean()
assert not np.isclose(parents, mixed), "that still holds the always-takers"
gap = (degree*went)[won].mean() - (degree*went)[~won].mean()
assert np.isclose(parents, gap/(a - b)), "subtract the losers who went"
print(f"Winning moved {share:.0%} of the applicants.")
print(f"The course adds {late:.2f} to their pay.")
print(f"{parents:.0%} of them have a parent with a degree,")
print(f"against {mixed:.0%} of the winners who went.")
```

```python solution
import numpy as np

rng = np.random.default_rng(21)
n = 8000
degree = (rng.random(n) < 0.36).astype(float)
place = rng.beta(np.where(degree == 1, 1.0, 1.7), 1.0)
won = rng.random(n) < 0.5
went = place <= np.where(won, 0.45, 0.20)
pay = 3.2 + 0.5*degree + (0.9 - place)*went + 0.6*rng.normal(size=n)

def gap(v):
    return v[won].mean() - v[~won].mean()

share = gap(went.astype(float))
late = gap(pay)/share
parents = gap(degree*went)/share
```

hint: One small function does all three: mean among winners, minus mean among losers.
hint: `late` is the gap in pay divided by the gap in who went.
hint: For `parents`, take the gap of `degree*went` and divide it by `share`.
success: You described a group of people without being able to name one of them.

=== read | iv2sls-late-curve | One curve behind every instrument
skills: iv2sls.marginal-effects
minutes: 9
level: advanced

The mayor of town B has her 0.25 and a plan. The course does good, so she will make it compulsory. One fifth of the people stayed away even when they had won. What will the course do for them?

Her study cannot say, because its lottery never moved them. To speak about them you need a picture that holds everybody.

Line the people up by reluctance. Let $u_i$ be the place of person $i$, from 0 for the keenest to 1 for the most reluctant. When a share $p$ of the people goes, it is the people with $u_i \le p$. The lottery moves that mark from $p_0$ to $p_1$. The compliers are the people who stand between the two marks.

::: statement The marginal treatment effect
Let $p(z)$ be the share who go when the instrument is $z$. Let $d_i = 1$ exactly when $u_i \le p(z_i)$, with $u_i$ uniform on 0 to 1. Let $z_i$ be independent of $u_i$, $y_i(1)$ and $y_i(0)$ together. The gain at place $u$ is

$$
m(u) = \E[\,y_i(1) - y_i(0) \mid u_i = u\,].
$$

An instrument that moves the share from $p_0$ to $p_1$ estimates the average of $m$ between them:

$$ {#eq:window}
\text{LATE} = \frac{1}{p_1 - p_0}\int_{p_0}^{p_1} m(u)\,du.
$$

If the share can be moved smoothly, the curve itself is visible:

$$
m(p) = \frac{d}{dp}\,\E[\,y_i \mid p(z_i) = p\,].
$$
:::

Economists call $m$ the marginal treatment effect. Heckman and Vytlacil showed that the usual averages are all averages of this one curve, each with weights of its own [@heckman2005]. And the line of people assumes nothing new. It says the same as the four assumptions of the LATE theorem, which is Vytlacil's equivalence result [@vytlacil2002].

::: proof From the line to the window
Pay is $y_i = y_i(0) + d_i\,\tau_i$. Given $z_i$, the people in the course are those with $u_i \le p(z_i)$, and $u_i$ does not depend on $z_i$. So

$$
\E[y_i \mid z_i = z] = \E[y_i(0)] + \int_0^{p(z)} m(u)\,du.
$$

Take this at two values of $z$ and subtract: the integral from $p_0$ to $p_1$ is left. The share in the course moves by $p_1 - p_0$. Their ratio is [eq:window]. If $p$ varies smoothly, differentiate the integral at its upper end and $m(p)$ comes out.
:::

::: example Five questions put to one curve
In the simulated towns the gain falls in a straight line, $m(u) = 0.9 - u$.

| Question | People | Average gain |
|---|---|---|
| Town A's lottery | 0.10 to 0.30 | 0.70 |
| Town B's lottery | 0.50 to 0.80 | 0.25 |
| Those who go in town A without help | 0 to 0.10 | 0.85 |
| Everybody | 0 to 1 | 0.40 |
| Making it compulsory in town B | 0.80 to 1 | 0.00 |

The course is worth 0.25 to the people whom town B moved. Forcing the rest to come is worth nothing on average, and half of them would lose.
:::

::: pitfall Two instruments, two lines
With several instruments, "no defiers" asks that every one of them orders people in the same way. A shorter road to college may move Ann and not Ben, while a grant moves Ben and not Ann. With more than one instrument the condition can hold only if people choose in effectively the same way [@mogstad2021]. Report each instrument's own window before you pool them.
:::

::: practice Beside every estimate
- Write $p_0$ and $p_1$: "attendance rose from 50 % to 80 %".
- Say who stands outside the window, and whether your policy reaches them.
:::

```python check
import numpy as np
m = lambda a, b: np.mean(0.9 - np.linspace(a, b, 100001))
for a, b, want in [(.1, .3, .7), (.5, .8, .25), (0, .1, .85), (0, 1, .4), (.8, 1, 0)]:
    assert abs(m(a, b) - want) < 1e-9
assert m(.9, 1) < 0 < m(.8, .9)
```

=== read | iv2sls-late-states | Two states, two answers
skills: iv2sls.marginal-effects, iv2sls.compliers
minutes: 9
level: advanced
figure: iv2sls-hands/late

In 2008 Oregon could insure some of its poor and not all of them, so it drew lots. Insurance sent those whom the draw reached to the emergency room more often, not less [@taubman2014]. A reform of 2006 in Massachusetts made people without insurance pay a penalty. There the visits fell.

Which study was wrong?

Neither study was wrong, says Kowalski, and she argues it from the averages of three kinds of people [@kowalski2023]. In Oregon 15 % of the losers and 41 % of the winners took up the insurance.

| Visits in 19 months | Always-takers | Compliers | Never-takers |
|---|---|---|---|
| With insurance | 1.89 | 1.45 | *0.55* |
| Without | *1.35* | 1.19 | 0.85 |
| What insurance adds | *+0.54* | +0.27 | *−0.29* |

Four of the averages are seen, by [the subtraction you know](/lab/instrumental-variables-2sls/#iv2sls-late-who). The numbers in italics are not. Nobody saw always-takers without insurance, or never-takers with it. They were added, with a ruler.

::: statement A curve from four averages
Let the four assumptions of [the theorem](/lab/instrumental-variables-2sls/#iv2sls-late-four) hold, and let $u_i$ be a person's place on the line from keen to reluctant. Suppose that $\E[y_i(1) \mid u_i = u]$ is a straight line in $u$, and $\E[y_i(0) \mid u_i = u]$ another. If the draw moves the treated share from $p_0 > 0$ to $p_1 < 1$, both lines can be found. Their difference is the curve $m(u)$.
:::

::: proof Two points fix a line
Over a window, the average of a straight line is its value at the middle. Losers who are treated are the always-takers, with their middle at $p_0/2$. Winners who are not treated are the never-takers, with their middle at $(p_1 + 1)/2$. The compliers' two averages follow by subtraction, both with their middle at $(p_0 + p_1)/2$. So each line has two points. Always-takers and compliers give the line of $y_i(1)$, compliers and never-takers the line of $y_i(0)$.
:::

Brinch, Mogstad and Wiswall found this road from a single draw to a whole curve [@brinch2017].

In Oregon the line with insurance falls faster than the line without, and they cross at 0.48. Before that place insurance adds visits, and beyond it the visits fall. Massachusetts raised its share of insured from about 90 % to 95 %. There the same two lines say −0.58.

## How much of this do you know?

The +0.27 has a standard error of 0.15, so in this sample it cannot be told from zero. The full study, with earlier visits held fixed, found +0.41, which can. The −0.29 has an error of 0.42. And −0.58 is said about people far from any whom the draw moved.

So the lines do not prove why the two states differ. They show that two fair studies can disagree and both be right. What speaks for the story is health: the people whom Massachusetts moved were healthier than those whom Oregon moved.

## Two camps and what decides between them

One tradition reports the effect for the people who were moved, and stops. Its strength is that the design alone carries it. The other answers that policies are about other people, so the curve must be modelled and the assumptions printed. Each is right about its own question.

What decides is whether the people of your decision are the people of your instrument. If they are, report LATE. If they are not, no design will save you from an assumption. Mogstad, Santos and Torgovitsky show a middle way. Assume only what you believe, such as a curve that never rises. Then report the range of answers that is left [@mogstad2018].

A falling curve is no invention. For college in the United States, Carneiro, Heckman and Vytlacil found higher returns for people more likely to attend [@carneiro2011].

::: practice If you leave the window
- Set apart, in the same table, what was seen and what was added.
- Put the assumption in the same sentence as the number.
- Print the standard error of what you added. It grows with the distance.
:::

```python check
p0, p1 = 0.15, 0.41
at, co, nt = p0/2, (p0 + p1)/2, (p1 + 1)/2
fall1, fall0 = (1.45 - 1.89)/(co - at), (0.85 - 1.19)/(nt - co)
insured = lambda u: 1.45 + fall1*(u - co)
without = lambda u: 1.19 + fall0*(u - co)
m = lambda u: insured(u) - without(u)
assert abs(insured(nt) - 0.55) < .02 and abs(without(at) - 1.35) < .01
assert abs(m(at) - 0.54) < .01 and abs(m(co) - 0.27) < .011
assert abs(m(nt) + 0.29) < .03 and abs(m(0.925) + 0.58) < .04
assert abs(co + m(co)/(fall0 - fall1) - 0.48) < .01
assert 0.27/0.15 < 1.96
```

=== code | iv2sls-late-controls | Everybody gains, and the estimate is minus 0.9
skills: iv2sls.compliers, iv2sls.two-stage-least-squares
minutes: 12
level: advanced

An agency sends letters that offer a course. It writes to 60 % of the young, 20 % of the middle-aged and 60 % of the old. Within an age group, who gets a letter is pure luck.

The course raises everyone's pay, by 0.2 or by 1.0. You know that letters depend on age, so you control for age, with one column that says 0, 1 or 2. Before you run it: what is the lowest number this study could reasonably report?

```python
import numpy as np

rng = np.random.default_rng(8)
n = 60_000
age = rng.integers(0, 3, n)
chance = np.array([0.6, 0.2, 0.6])
letter = (rng.random(n) < chance[age]).astype(float)

# In the middle group most people go without any letter.
r = rng.random(n)
always = r < np.array([0.1, 0.6, 0.1])[age]
complier = ~always & (r < np.array([0.4, 0.9, 0.4])[age])
goes = (always | (complier & (letter == 1))).astype(float)

# Nobody loses. Without the course, pay rises evenly with age.
gain = np.array([0.2, 1.0, 0.2])[age]
pay = 2.4 + 0.6*age + gain*goes + 0.5*rng.normal(size=n)

def without(v, W):
    return v - W @ np.linalg.lstsq(W, v, rcond=None)[0]

def two_stage(y, x, z, W):
    y, x, z = without(y, W), without(x, W), without(z, W)
    b = (z @ y)/(z @ x)
    e = y - b*x
    return b, np.sqrt((z**2 @ e**2))/abs(z @ x)

line = np.column_stack([np.ones(n), age])
boxes = np.eye(3)[age]
for name, W in [("age as a line", line), ("age as groups", boxes)]:
    b, se = two_stage(pay, goes, letter, W)
    print(f"{name:14s} 2SLS {b:5.2f}  (se {se:.2f})")
print(f"smallest and largest gain: {gain.min():.1f}, {gain.max():.1f}")
print(f"average gain of the compliers: {gain[complier].mean():.2f}")
fit = letter - without(letter, line)
print("chance of a letter      0.60 0.20 0.60")
print("what the line believes ", *[f"{fit[age == g].mean():.2f}"
                                   for g in range(3)])
```

The control was there, and it had the wrong shape. A line through 0.6, 0.2 and 0.6 is flat. So the regression believes that a letter was equally likely at every age. It reads the few letters of the middle-aged as a push away from the course.

The middle group is full of people who went without a letter and gained a full 1.0. The regression counts their gains with a minus sign.

It takes both, a wrong shape and people who differ. Pay without the course rises evenly with age here, so give everybody a gain of 0.4 and even the straight line finds it.

::: statement When 2SLS with controls is an average of gains
Let the four assumptions of [the theorem](/lab/instrumental-variables-2sls/#iv2sls-late-four) hold among people with the same controls $w$. If the controls in the regression can reproduce $\P(z = 1 \mid w)$ exactly, 2SLS converges to a weighted average of the LATEs at each $w$. The weights are positive: the share of people at $w$, times $p(w)(1 - p(w))$ with $p(w) = \P(z = 1 \mid w)$, times their share of compliers. A dummy for every value of $w$ always reproduces the chance.
:::

::: proof Take out the chance of a letter
The controls reproduce $p(w)$, so what they leave of $z$ is $z - p(w)$. 2SLS is the average of $(z - p(w))\,y$ over the average of $(z - p(w))\,d$.

Look at people with one $w$. Among them the average of $(z - p)\,y$ is $p(1 - p)$ times the gap in $y$ between $z = 1$ and $z = 0$. By the theorem that gap is their share of compliers times the LATE at $w$. For $d$ the gap is the share of compliers alone. Add up over $w$, and divide.

A straight line fails at the first step. What it leaves of $z$ still differs between the ages, and so it picks up everything else that does.
:::

This explains the last gap too. With groups, 2SLS says 0.41, while the compliers gain 0.46 on average. Both average the same people. 2SLS gives more weight to ages at which a letter was closer to a coin toss.

Blandhol, Bonney, Mogstad and Torgovitsky proved that, without further assumptions, only controls this flexible will do. They looked at thirteen empirical studies and found strong evidence that the usual reading of 2SLS is far from accurate [@blandhol2026]. Słoczyński shows a related failure when the instrument pushes some groups up and others down. His remedy is to let the first stage differ between groups [@sloczynski2026].

With many traits there are too many groups for dummies. Then learn the chance of a letter with a [flexible method, fitted on other people](/lab/causal-machine-learning/#causalml-orthogonal-seen), and take that out instead.

```python check
assert round(two_stage(pay, goes, letter, line)[0], 2) == -0.91
assert round(two_stage(pay, goes, letter, boxes)[0], 2) == 0.41
assert round(gain[complier].mean(), 2) == 0.46
# whoever got a letter and went because of it is another group
assert round(gain[complier & (letter == 1)].mean(), 1) == 0.3
big = np.random.default_rng(80)
same = 2.4 + 0.6*age + 0.4*goes + 0.1*big.normal(size=n)
assert abs(two_stage(same, goes, letter, line)[0] - 0.4) < 0.03
```

=== quiz | iv2sls-late-winner | She won and she went
skills: iv2sls.compliers
minutes: 3
level: advanced

Ada won the lottery and took the course. There are no defiers. What do you know about her?

- [ ] She is a complier. :: She did what the lottery offered, but she might have gone without winning as well.
- [ ] She is an always-taker. :: Going after a win does not show that she would go after a loss.
- [x] She is a complier or an always-taker. :: You see what she did after winning, never what she would have done after losing. The data cannot say which.
- [ ] Nothing: she could be any of the four kinds. :: Two kinds are ruled out. A never-taker and a defier would have stayed.
hint: Ask what each of the four kinds does after winning.
explain: Winners who go are a mixture. Losers who go are always-takers for certain, which is what makes the subtraction possible.

=== numeric | iv2sls-late-average | From one fifth to three fifths
skills: iv2sls.marginal-effects
minutes: 4
level: advanced

The gain from a course falls in a straight line, from 0.90 for the keenest person to −0.10 for the most reluctant. A fair lottery raises attendance from 20 % to 60 %. What does 2SLS report?

answer: 0.5
tol: 0.01
hint: Find the people whom the lottery moved, and average their gains.
hint: On a straight line the average over a window is its middle value.
explain: The window runs from 0.2 to 0.6 and its middle is 0.4. The gain there is 0.90 − 0.40 = 0.50.

```python check
import numpy as np
u = np.linspace(0.2, 0.6, 100001)
answer = np.mean(0.90 - 1.00*u)
```

=== match | iv2sls-late-names | Five averages of one course
skills: iv2sls.marginal-effects, iv2sls.compliers
minutes: 5
level: advanced

Each name on the left is an average of the same gains over different people. Find its description.

The local average effect (LATE) => The mean gain of people who go only if they win
The effect on the treated (ATT) => The mean gain of everyone who took the course, pushed or not
The average effect (ATE) => The mean gain if all took the course instead of nobody
The reduced form => What winning adds to mean pay, spread over all who won
The marginal effect at 0.8 => The gain of people who go only when four in five do

=== case | iv2sls-late-minister | Should everyone have to go?
skills: iv2sls.compliers, iv2sls.marginal-effects
minutes: 8
level: advanced

A ministry invited unemployed people to a training course, choosing whom to invite by lottery. It now wants to make the course compulsory. You are asked for a page.

| | Not invited | Invited |
|---|---|---|
| Took the course | 12 % | 36 % |
| In work a year later | 41.0 % | 45.8 % |

| | Moved by the letter | Stayed away though invited |
|---|---|---|
| Out of work for more than two years | 18 % | 55 % |
| Aged over 50 | 14 % | 39 % |

step: What is the effect of the course, and for whom?
- [ ] It raises the chance of work by 4.8 points, for people who were invited. :: That is what the letter does. Most people who got one never went.
- [x] It raises the chance of work by 20 points for the 24 % it moved. :: 4.8 points over 0.24, for the people who go only when invited.
- [ ] It raises the chance of work by 20 points, for unemployed people. :: The number is right and the group is not. Three in four people were not moved.
- [ ] It raises the chance of work by 13 points, for the 36 % who went. :: 4.8 over 0.36 charges the letter with the 12 % who would have gone anyway.
explain: Divide the gap in work by the gap in attendance: 4.8/24 = 20 points. The people are those who made the gap.

step: The minister writes: "Compulsory training will lift employment by 20 points." What do you answer?
- [ ] Agreed: the lottery was fair, so its number holds for all of them. :: A fair draw makes the number right for the people it moved, and for nobody else.
- [ ] The effect on the others must be zero, or they would have come. :: They may misjudge it, or face costs. Staying away does not reveal the size of a gain.
- [x] The study is silent about those who stayed away. :: The letter never moved them, and they are older and longer out of work.
explain: The rule would reach the 64 % who stayed away though invited. The table says that they are different people.

step: What would tell the ministry more, before it decides?
- [x] A second lottery with a stronger push, such as paid travel and childcare. :: It moves people further down the line, who are closer to those the rule would reach.
- [ ] The same lottery with ten times as many people. :: That gives the same window with a smaller standard error.
- [ ] A regression of work on training with controls for age and duration. :: Those who come by themselves differ in ways that no column records.
explain: Only a push that reaches reluctant people can show what they gain. If the two lotteries differ, you have two points of the curve.

```python check
import numpy as np
assert np.isclose((45.8 - 41.0)/(0.36 - 0.12), 20.0)
assert round((45.8 - 41.0)/0.36) == 13
```
