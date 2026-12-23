---
course: mle
module: latent
title: 6 · What you did not observe
summary: Groups nobody labelled, states nobody wrote down, and the algorithm that fills them in.
---

=== read | mle-latent-idea | Two groups nobody labelled
skills: mle.hidden-regimes, mle.em-algorithm
minutes: 8
level: advanced

From 1959 to 2009 the American economy grew by 0.78 % a quarter, on average. Some of those 202 quarters were slumps and most were not. The file does not say which. It holds growth and nothing else.

Can the numbers label themselves? Here are four of them, and what a model with two groups makes of each.

| Quarter | Growth | Chance that it belongs to the slump |
|---|---|---|
| 1980, second | −2.07 % | 98 % |
| 1974, first | −0.88 % | 51 % |
| 2001, first | −0.33 % | 14 % |
| 1999, fourth | 1.78 % | 0 % |

Nobody told the model what a slump is. It found a small group, 6 % of the quarters, around a loss of 0.99 %. Beside it stands a large one, around a gain of 0.89 %. And it does not hand out labels. It hands out chances.

## A sum inside the logarithm

Say that each quarter is drawn from one of two bell curves: from the first with chance $p$, from the second otherwise. You see the growth and not the draw. A likelihood says what you saw, so it must add up both ways in which a quarter can have come about.

::: statement A mixture, and the chances it gives
Let $y_1, \dots, y_n$ be independent. Each comes with chance $p$ from a law with density $f_1$, and otherwise from one with density $f_2$. Nobody records which. The log-likelihood is

$$
\ell = \sum_{i=1}^{n} \log\big[\, p\,f_1(y_i) + (1-p)\,f_2(y_i) \,\big].
$$

Once $y_i$ is seen, the chance that it came from the first law is

$$ {#eq:chance}
w_i = \frac{p\,f_1(y_i)}{p\,f_1(y_i) + (1-p)\,f_2(y_i)}.
$$

If $f_1$ is a normal density with a centre $m_1$ of its own, then at every interior top of the hill

$$ {#eq:circle}
\hat m_1 = \frac{\sum_i \hat w_i\, y_i}{\sum_i \hat w_i}.
$$
:::

Look at the last two formulas together. The centre needs the chances, and the chances need the centre. It is a circle, and no formula breaks it. The next lessons walk round it.

::: proof Where the circle comes from
The bracket adds the two ways to see $y_i$: the draw picks the first law, or it does not. The chance $w_i$ is Bayes' rule: the first way as a share of both.

Now move $m_1$. Only $f_1$ depends on it, and for a normal density with spread $s_1$ the slope is $\partial f_1/\partial m_1 = f_1 \cdot (y - m_1)/s_1^2$. Therefore

$$
\begin{aligned}
\frac{\partial \ell}{\partial m_1} &= \sum_i \frac{p\,f_1(y_i)}{p\,f_1(y_i) + (1-p)\,f_2(y_i)}\cdot\frac{y_i - m_1}{s_1^2} \\
&= \sum_i w_i\,\frac{y_i - m_1}{s_1^2}.
\end{aligned}
$$

At an interior top the slope is zero. Solve for $m_1$ and you have [eq:circle].
:::

A mixture hill has two habits you must know. The first is harmless: swap the groups, and $p$ with $1-p$, and nothing changes. So every top has a twin at the same height, with a dip between them. "First" and "second" mean nothing until you order them, by centre for instance. The second habit is not harmless.

::: pitfall A hill without a summit
Give each group a spread of its own. Now put the first centre exactly on one observation and shrink its spread $s_1$ towards zero. The density there is $p/(s_1\sqrt{2\pi})$, which grows without limit, while the second group still explains all the others. So the likelihood has no highest point at all.

Software then reports a *local* top, or a group that holds one observation with a spread of 0.0001. With a single spread for both groups the hole closes, which is why this lesson used one.
:::

::: practice Before you name a group
- Print its centre, its spread and its share. Only then decide whether it deserves a name.
- Climb from many first guesses, and report the height that each one reached.
- With separate spreads, say how small a spread you allowed.
:::

```python check
import numpy as np
import statsmodels.api as sm
d = sm.datasets.macrodata.load_pandas().data
g = 100*np.log(d["realgdp"]).diff().to_numpy()[1:]
when = (d["year"] + (d["quarter"] - 1)/4).to_numpy()[1:]
def bell(y, m, s):
    return np.exp(-0.5*((y - m)/s)**2)/(s*np.sqrt(2*np.pi))
m1, m2, s, p = -2.0, 1.0, 1.0, 0.3
for _ in range(300):
    a, b = p*bell(g, m1, s), (1 - p)*bell(g, m2, s)
    w = a/(a + b)
    m1, m2 = w @ g/w.sum(), (1 - w) @ g/(1 - w).sum()
    s2 = (w @ (g - m1)**2 + (1 - w) @ (g - m2)**2)/len(g)
    s, p = np.sqrt(s2), w.mean()
assert len(g) == 202 and round(g.mean(), 2) == 0.78
assert (round(m1, 2), round(m2, 2), round(p, 2)) == (-0.99, 0.89, 0.06)
for t, y, chance in [(1980.25, -2.07, 0.98), (1974.0, -0.88, 0.51),
                     (2001.0, -0.33, 0.14), (1999.75, 1.78, 0.0)]:
    k = int(np.argmin(abs(when - t)))
    assert (round(g[k], 2), round(w[k], 2)) == (y, chance), (t, g[k], w[k])
```

=== interactive | mle-latent-dial | Climb one step at a time
skills: mle.em-algorithm
minutes: 6
level: advanced
param: steps | Steps taken | 0 to 60 by 1 | 2
param: gap | Distance between the groups, in spreads | 1 to 5 by 0.25 | 3
param: share | True share of the left group | 0.1 to 0.5 by 0.05 | 0.3

Four hundred simulated people from two groups, and nobody wrote down who is who. The climb starts from two bells side by side. Each step gives everyone a chance of belonging to either group, then moves the bells to the weighted averages. The lower part of each bar now belongs to the left bell, the upper part to the right one.

Walk the steps up slowly at a distance of 3. Then set the distance to 1.5 and guess how many steps the climb needs now.

```python
import numpy as np
import matplotlib.pyplot as plt

rng = np.random.default_rng(4)
steps, gap, share, n = int({{steps}}), {{gap}}, {{share}}, 400
# the column that nobody gets to see
left = rng.random(n) < share
y = rng.normal(size=n) + np.where(left, -gap/2, gap/2)

def bell(y, m, s):
    return np.exp(-0.5*((y - m)/s)**2)/(s*np.sqrt(2*np.pi))

m1, m2, s, p, road = y.mean() - 1, y.mean() + 1, 1.0, 0.5, []
for _ in range(1500):
    a, b = p*bell(y, m1, s), (1 - p)*bell(y, m2, s)
    w = a/(a + b)             # the chance of the left group
    road.append((np.log(a + b).sum(), m1, m2, s, p, w))
    if len(road) > 60 and road[-1][0] - road[-2][0] < 1e-10:
        break
    m1, m2 = w @ y/w.sum(), (1 - w) @ y/(1 - w).sum()
    p = w.mean()
    s = np.sqrt((w @ (y - m1)**2 + (1 - w) @ (y - m2)**2)/n)

below = road[-1][0] - np.array([r[0] for r in road])
needed = int(np.argmax(below < 0.01))
leaves = np.sqrt(below[needed + 3]/below[needed + 2])
height, m1, m2, s, p, w = road[steps]
x = np.linspace(y.min() - 0.5, y.max() + 0.5, 300)
bins = np.linspace(x[0], x[-1], 40)
plt.figure(figsize=(6, 3.7))
plt.hist([y, y], bins=bins, weights=[w, 1 - w], stacked=True,
         density=True, color=["C0", "C3"], alpha=0.75)
plt.plot(x, p*bell(x, m1, s), color="C1")
plt.plot(x, (1 - p)*bell(x, m2, s), color="C1")
plt.yticks([])
plt.xlabel("what was measured")
print(f"after {steps} steps: {m1:.2f} and {m2:.2f}, share {p:.2f}")
print(f"the truth:     {-gap/2:.2f} and {gap/2:.2f}, share {share:.2f}")
print(f"log-likelihood {height:.2f}, {below[steps]:.2f} below the top")
print(f"the climb takes {needed} steps; "
      f"near the top each leaves {leaves:.0%} of the way")
```

The farther apart the groups, the shorter the climb: 13 steps at a distance of 3, and 66 at 1.5. When they overlap, a person's value says little about the group, so each step moves the bells only a little. The next lesson turns that last line of the output into a law.

```python check
def steps_needed(gap):
    rng = np.random.default_rng(4)
    left = rng.random(400) < 0.3
    y = rng.normal(size=400) + np.where(left, -gap/2, gap/2)
    m1, m2, s, p, road = y.mean() - 1, y.mean() + 1, 1.0, 0.5, []
    for _ in range(1500):
        a, b = p*bell(y, m1, s), (1 - p)*bell(y, m2, s)
        w = a/(a + b)
        road.append(np.log(a + b).sum())
        m1, m2 = w @ y/w.sum(), (1 - w) @ y/(1 - w).sum()
        p = w.mean()
        s = np.sqrt((w @ (y - m1)**2 + (1 - w) @ (y - m2)**2)/400)
    return int(np.argmax(road[-1] - np.array(road) < 0.01))
walk = [steps_needed(g) for g in (1.5, 2, 3, 4, 5)]
assert walk[0] == 66 and walk[2] == needed == 13, walk
assert walk == sorted(walk, reverse=True)
```

=== read | mle-latent-climb | Why every step goes up
skills: mle.em-algorithm
minutes: 10
level: advanced

Suppose somebody had labelled the 202 quarters. Then the estimate would be child's play: two averages, one spread, one share.

Nobody did, so do the next best thing. Guess the two bells. Let them give every quarter its chances. Now take the averages as if each quarter belonged to both groups at once, in proportion to those chances. The bells move. Do it again.

This is the **EM algorithm**. The expectation step fills the missing column with chances. The maximisation step does the easy estimation that a full table would allow. Dempster, Laird and Rubin gave the method its name and its general form in 1977 [@dempster1977].

| Step | Log-likelihood on US growth |
|---|---|
| 0, a poor guess | −313.42 |
| 1 | −257.08 |
| 2 | −257.05 |
| 5 | −257.01 |
| 20 | −256.99 |

It needs no derivative and no step length, and it never looks at the hill it is climbing. Yet it has never been seen to go down. Why not?

::: statement The step that cannot fall
Let $x$ be what you saw and $z$ what you did not. Write $Q(\theta \mid \theta')$ for the average of $\log f(x, z; \theta)$ over $z$, given $x$, with chances computed at $\theta'$. A step of EM replaces $\theta'$ by a $\theta$ that makes $Q(\theta \mid \theta')$ largest. Then

$$ {#eq:up}
\ell(\theta) - \ell(\theta') \ge Q(\theta \mid \theta') - Q(\theta' \mid \theta') \ge 0.
$$

Near a top $\hat\theta$, for a single smooth parameter, each step leaves this share of the distance:

$$ {#eq:rate}
r = 1 - \frac{\mathcal{I}_{\text{seen}}}{\mathcal{I}_{\text{full}}}.
$$

Here $\mathcal{I}_{\text{seen}}$ is the bend of $\ell$ at the top, and $\mathcal{I}_{\text{full}}$ that of $Q$: the information you would have if $z$ had been written down.
:::

So EM is exactly as slow as your data are ignorant. If the labels would double the information, half of the distance is left after each step. With several parameters the slowest direction decides. In US growth it keeps 84 % a step, because five sixths of the information in that direction went missing with the labels.

::: proof Both halves
For every $z$ the rule of conditional chances says $\log f(x;\theta) = \log f(x,z;\theta) - \log f(z \mid x;\theta)$. Average both sides over $z$, given $x$, at $\theta'$. The left side does not contain $z$, so

$$
\ell(\theta) = Q(\theta \mid \theta') - H(\theta \mid \theta'),
$$

where $H(\theta\mid\theta')$ is the average of $\log f(z \mid x;\theta)$. The average is taken under the law at $\theta'$, and no other law gives a higher average logarithm than that law itself. This is the inequality of [module 1](/lab/maximum-likelihood-numerical-econometrics/#mle-likelihood-guide). So $H(\theta\mid\theta') \le H(\theta'\mid\theta')$. Write the identity at $\theta$ and at $\theta'$ and subtract:

$$
\begin{aligned}
\ell(\theta) - \ell(\theta') &= Q(\theta\mid\theta') - Q(\theta'\mid\theta') \\
&\quad + \underbrace{H(\theta'\mid\theta') - H(\theta\mid\theta')}_{\ge\, 0}.
\end{aligned}
$$

The new $\theta$ makes $Q$ largest, so the first difference is not negative either.

For the speed, call one step $M$. It solves $Q_1(M(\theta') \mid \theta') = 0$, where $Q_1$ is the slope of $Q$ in its first argument. Differentiate in $\theta'$ at the top, where $M(\hat\theta) = \hat\theta$. This gives $Q_{11}M' + Q_{12} = 0$. Because $H$ is flat at $\theta = \theta'$, the slope of $\ell$ is $\ell'(\theta) = Q_1(\theta\mid\theta)$, and so $\ell'' = Q_{11} + Q_{12}$. Together

$$
M'(\hat\theta) = -\frac{Q_{12}}{Q_{11}} = 1 - \frac{\ell''}{Q_{11}} = 1 - \frac{\mathcal{I}_{\text{seen}}}{\mathcal{I}_{\text{full}}}.
$$

A smooth step multiplies small distances by its derivative.
:::

::: pitfall Standing still is not arriving
Start the two bells on US growth at 0 and at 2 % a quarter. After 100 steps the log-likelihood is −260.245, and one more step adds 0.00007. Most software would stop and say "converged".

A single bell reaches −260.247. The climb has found one group and drawn it twice. Keep going, and after some 500 steps it leaves the ledge and reaches −256.99.

The slope is no warning either, because on the ledge it is nearly zero too. The bend is: in one direction the hill still curves upwards there. Wu worked out in 1983 what may be promised: under broad conditions the climb ends at a point where the slope is zero [@wu1983]. That can be a ledge or a lower top.
:::

::: practice How to use it well
- Start from twenty guesses. Keep the best sensible top, and say how many of them reached it.
- Where the climb stops, ask the [four questions](/lab/maximum-likelihood-numerical-econometrics/#mle-optimization-guide) of module 4. The second one, about the bend, finds the ledge.
- Take standard errors from the bend of $\ell$, never from the filled-in table. For the centre of the slump the table says 0.21 and the hill says 0.37. Louis showed how to get the second from the pieces of the algorithm [@louis1982].
:::

```python check
import numpy as np
import statsmodels.api as sm
d = sm.datasets.macrodata.load_pandas().data
g = 100*np.log(d["realgdp"]).diff().to_numpy()[1:]
def bell(y, m, s):
    return np.exp(-0.5*((y - m)/s)**2)/(s*np.sqrt(2*np.pi))
def climb(m1, m2, s, p, steps):
    road = []
    for _ in range(steps + 1):
        a, b = p*bell(g, m1, s), (1 - p)*bell(g, m2, s)
        w = a/(a + b)
        road.append(np.log(a + b).sum())
        at = m1, m2, s, p
        m1, m2 = w @ g/w.sum(), (1 - w) @ g/(1 - w).sum()
        s2 = (w @ (g - m1)**2 + (1 - w) @ (g - m2)**2)/len(g)
        s, p = np.sqrt(s2), w.mean()
    return np.array(road), at, w
road, at, w = climb(-2.0, 1.0, 1.0, 0.3, 400)
told = [-313.42, -257.08, -257.05, -257.01, -256.99]
assert [round(road[k], 2) for k in (0, 1, 2, 5, 20)] == told
assert np.diff(road).min() > -1e-10
# the height is quadratic in the distance, so the share is a root
gap = road[-1] - road
r = np.sqrt(gap[31]/gap[30])
assert abs(r - 0.835) < 0.004, r
ledge, where, _ = climb(0.0, 2.0, 0.8, 0.3, 1200)
one = np.log(bell(g, g.mean(), g.std())).sum()
assert (round(ledge[100], 3), round(one, 3)) == (-260.245, -260.247)
assert 0.00006 < ledge[101] - ledge[100] < 0.00008
assert 450 < np.argmax(ledge > ledge[-1] - 0.01) < 550
assert round(ledge[-1], 2) == -256.99
h, I = 1e-3, np.eye(4)
def f(t):
    s, p = np.exp(t[2]), 1/(1 + np.exp(-t[3]))
    return np.log(p*bell(g, t[0], s) + (1 - p)*bell(g, t[1], s)).sum()
def look(at):
    # the slope and the second derivatives of the hill at a place
    t = np.array([at[0], at[1], np.log(at[2]), np.log(at[3]/(1 - at[3]))])
    slope, H = np.zeros(4), np.zeros((4, 4))
    for i in range(4):
        slope[i] = (f(t + h*I[i]) - f(t - h*I[i]))/(2*h)
        for j in range(4):
            u, v = h*(I[i] + I[j]), h*(I[i] - I[j])
            H[i, j] = (f(t + u) - f(t + v) - f(t - v) + f(t - u))/(4*h*h)
    return slope, H
slope, H = look(climb(0.0, 2.0, 0.8, 0.3, 100)[1])
assert abs(slope).max() < 0.06, slope
assert np.linalg.eigvalsh(H)[-1] > 0.1, np.linalg.eigvalsh(H)
H = look(at)[1]
assert np.linalg.eigvalsh(H)[-1] < -1
assert round(np.sqrt(np.linalg.inv(-H)[0, 0]), 2) == 0.37
assert round(at[2]/np.sqrt(w.sum()), 2) == 0.21
```

=== code | mle-latent-growth | One economy, two stories
skills: mle.hidden-regimes, mle.em-algorithm
minutes: 10
level: advanced

The same 202 quarters, and now each group may have a spread of its own. The climb starts twice. The first guess is a historian's: slump and normal. The second is an engineer's: wild and calm. Both groups of the second guess have the same centre.

Before you run it, say which story you expect to end higher.

```python
import numpy as np
import matplotlib.pyplot as plt
import statsmodels.api as sm

# United States, quarters from 1959 to 2009
d = sm.datasets.macrodata.load_pandas().data
growth = 100*np.log(d["realgdp"]).diff().to_numpy()[1:]
early = d["year"].to_numpy()[1:] < 1984

def bell(y, m, s):
    return np.exp(-0.5*((y - m)/s)**2)/(s*np.sqrt(2*np.pi))

def climb(m, s, p, steps=300):
    m, s, p = np.array(m), np.array(s), np.array([p, 1 - p])
    y = growth[:, None]
    for _ in range(steps):
        # expectation: one column a group, filled with chances
        ways = p*bell(y, m, s)
        w = ways/ways.sum(1, keepdims=True)
        # maximisation: averages weighted by the chances
        m = (w*y).sum(0)/w.sum(0)
        s = np.sqrt((w*(y - m)**2).sum(0)/w.sum(0))
        p = w.mean(0)
    return m, s, p, w, np.log(ways.sum(1)).sum()

stories = {
    "slump and normal": climb([-2.0, 1.0], [0.8, 0.8], 0.3),
    "wild and calm": climb([0.8, 0.8], [1.2, 0.4], 0.5),
}
one = np.log(bell(growth, growth.mean(), growth.std())).sum()
print(f"one group: log-likelihood {one:.1f}")

x = np.linspace(-3, 4.5, 400)
plt.figure(figsize=(6, 3.7))
plt.hist(growth, bins=40, density=True, color="C0", alpha=0.5)
colours = {"slump and normal": "C2", "wild and calm": "C1"}
for title, (m, s, p, w, height) in stories.items():
    print(f"{title}: log-likelihood {height:.1f}")
    for k in (0, 1):
        print(f"   {p[k]:.0%} of quarters, "
              f"centre {m[k]:.2f}, spread {s[k]:.2f}")
    curve = (p*bell(x[:, None], m, s)).sum(1)
    plt.plot(x, curve, color=colours[title], label=title)
plt.xlabel("growth of output in a quarter, %")
plt.yticks([])
plt.legend()

calm = stories["wild and calm"][3][:, 1]
print(f"calm quarters: {calm[early].mean():.0%} before 1984, "
      f"{calm[~early].mean():.0%} after")
```

The engineer ends higher, by almost five points. The best-fitting pair of groups has nothing to do with slumps: its centres are 0.80 and 0.72. What differs is how much a quarter shakes.

Neither height is a summit, because with free spreads there is none. They are two tops where a climb can end, and the first guess chose between them. So the question "are there two groups?" hides another: two groups of what?

The mixture has a clue it cannot use. The calm quarters are more common after 1984, but shuffle the 202 quarters and both fits stay exactly the same. The model has no memory. It gets one in [A state that remembers](/lab/maximum-likelihood-numerical-econometrics/#mle-latent-regimes).

=== codechallenge | mle-latent-step | Write the two halves of a step
skills: mle.em-algorithm
minutes: 12
level: advanced

Two groups with one spread between them, on US growth. Write `chances`, which gives each quarter its chance of the first group. Then write `averages`, which returns both centres, the common spread and the share. The loop then climbs 300 steps from a poor guess.

```python starter
import numpy as np
import statsmodels.api as sm

d = sm.datasets.macrodata.load_pandas().data
y = 100*np.log(d["realgdp"]).diff().to_numpy()[1:]

def bell(y, m, s):
    return np.exp(-0.5*((y - m)/s)**2)/(s*np.sqrt(2*np.pi))

def chances(y, m1, m2, s, p):      # expectation
    return ...

def averages(y, w):                # maximisation
    m1 = ...
    m2 = ...
    s = ...                        # one spread for both
    p = ...
    return m1, m2, s, p

guess, heights = (-2.0, 1.0, 1.0, 0.3), []
for _ in range(300):
    m1, m2, s, p = guess
    both = p*bell(y, m1, s) + (1 - p)*bell(y, m2, s)
    heights.append(np.log(both).sum())
    guess = averages(y, chances(y, *guess))
```

```python tests
a, b = 0.3*bell(y, -2.0, 1.0), 0.7*bell(y, 1.0, 1.0)
w = chances(y, -2.0, 1.0, 1.0, 0.3)
assert np.shape(w) == y.shape, "one chance for each quarter"
assert np.allclose(w, a/(a + b)), "group 1's way to see y, over both ways"
m1, m2, s, p = averages(y, w)
right = w @ y/w.sum(), (1 - w) @ y/(1 - w).sum()
assert np.allclose((m1, m2), right), "weigh the centres by w and 1 - w"
assert np.isclose(p, w.mean()), "the share is the average chance"
right = (w @ (y - m1)**2 + (1 - w) @ (y - m2)**2)/len(y)
assert np.isclose(s**2, right), "one spread, around both centres"
assert np.diff(heights).min() > -1e-9, "a correct step never goes down"
m1, m2, s, p = guess
print(f"The slump holds {p:.0%} of the quarters, around {m1:.2f} %.")
print(f"The others stand around {m2:.2f} %.")
print(f"From {heights[0]:.1f} up to {heights[-1]:.2f}, and never down.")
```

```python solution
import numpy as np
import statsmodels.api as sm

d = sm.datasets.macrodata.load_pandas().data
y = 100*np.log(d["realgdp"]).diff().to_numpy()[1:]

def bell(y, m, s):
    return np.exp(-0.5*((y - m)/s)**2)/(s*np.sqrt(2*np.pi))

def chances(y, m1, m2, s, p):
    a, b = p*bell(y, m1, s), (1 - p)*bell(y, m2, s)
    return a/(a + b)

def averages(y, w):
    m1 = w @ y/w.sum()
    m2 = (1 - w) @ y/(1 - w).sum()
    s2 = (w @ (y - m1)**2 + (1 - w) @ (y - m2)**2)/len(y)
    return m1, m2, np.sqrt(s2), w.mean()

guess, heights = (-2.0, 1.0, 1.0, 0.3), []
for _ in range(300):
    m1, m2, s, p = guess
    both = p*bell(y, m1, s) + (1 - p)*bell(y, m2, s)
    heights.append(np.log(both).sum())
    guess = averages(y, chances(y, *guess))
```

hint: Let `a = p*bell(y, m1, s)` and `b = (1 - p)*bell(y, m2, s)`. The chance is `a/(a + b)`.
hint: A weighted average is `w @ y/w.sum()`. The second group uses `1 - w`.
hint: The squared spread is `(w @ (y - m1)**2 + (1 - w) @ (y - m2)**2)/len(y)`.
success: Two weighted averages, taken again and again, found the slumps in a file that never mentions them.

=== read | mle-latent-regimes | A state that remembers
skills: mle.hidden-regimes
minutes: 10
level: advanced
figure: mle-hands/latent

Shuffle the quarters and the mixture does not notice. But slumps come in runs. If this quarter was one, the next is likely to be one too. Hamilton put that into a model in 1989: a hidden state that moves like a chain, where tomorrow's chances depend on today's state [@hamilton1989].

That one change turns a pile of quarters into a history. The chances can now be computed one quarter at a time, each from the last.

::: statement Hamilton's filter
The state $s_t$ is 1 or 2 and stays where it is with chance $p_{11}$ or $p_{22}$. Given $s_t = j$, the observation $y_t$ has density $f_j$. Neither rule depends on anything earlier. Let $a_t$ be the chance of state 1 before quarter $t$ is seen, and $b_t$ the chance after. Then

$$
\begin{aligned}
b_t &= \frac{a_t f_1(y_t)}{a_t f_1(y_t) + (1-a_t) f_2(y_t)}, \\
a_{t+1} &= b_t\, p_{11} + (1-b_t)(1-p_{22}),
\end{aligned}
$$

and the log-likelihood is $\ell = \sum_t \log[\,a_t f_1(y_t) + (1-a_t) f_2(y_t)\,]$. A stay in state $j$ lasts $1/(1-p_{jj})$ quarters on average.
:::

::: proof Bayes' rule, once a quarter
Before $y_t$ is seen, state 1 has chance $a_t$. Seeing $y_t$ changes it by Bayes' rule, exactly as in a mixture with share $a_t$. Next quarter begins in state 1 in two ways: it was there and stayed, or it was in state 2 and left. That is the second line.

The density of the whole record is the product of the density of each quarter given those before it. Each of these is the bracket in $\ell$.

A stay lasts at least $k$ quarters with chance $p_{jj}^{\,k-1}$. The average length is the sum of these chances, $1 + p_{jj} + p_{jj}^2 + \dots = 1/(1-p_{jj})$.
:::

Set $p_{11} = 1 - p_{22}$ and begin with that chance too. Then $a_t$ is the same every quarter, the chain forgets, and the mixture is back. Memory costs two parameters, one for the chain and one for the first quarter. On US growth it lifts the log-likelihood from −257.0 to −247.7.

## What it finds

Climb from two guesses again, and again there are two stories.

| | Slump and growth | Wild and calm |
|---|---|---|
| Centres, % a quarter | −0.25 and 1.02 | 0.75 and 0.82 |
| Spreads | 0.72 for both | 1.10 and 0.40 |
| Average stay, quarters | 4.4 and 17.5 | 25 and 18 |
| Log-likelihood | −247.7 | −237.8 |

The first story finds seven of the eight recessions in the official record [@usrec], from one number a quarter. It marks 36 quarters as a slump. Of these, 31 lie inside a recession, and each of the other five stands right before or after one. It misses 2001, which was too mild: growth of 0.65, −0.27 and 0.35 %. The chance rises to 46 % there and no higher.

The second story fits better, by ten points. Its calm state begins in the third quarter of 1984 and covers 83 of the 94 quarters to the end of 2007. McConnell and Perez-Quiros had found that break in 2000 by other means, in the first quarter of 1984 [@mcconnell2000]. **A regime is whatever the likelihood gains most from, not what you had in mind.**

::: pitfall Hindsight is not foresight
Run the filter forwards and each chance uses only the past and the present. That is a **filtered** chance. Run back over the record afterwards, and every quarter also learns from what followed. That is a **smoothed** chance. In the spring of 2008 the first is 29 %. The second is 83 % for the same quarter. A picture of the second kind looks prophetic, and nobody could have drawn it at the time.
:::

## Are there two states at all?

The usual tables cannot say. If there is one state, the chances of staying describe nothing, so half of the parameters lose their meaning. In 1992 Hansen built a test for this case and could not reject a plain autoregression in favour of Hamilton's model. He found better evidence for states that come and go without any memory [@hansen1992]. Qu and Zhuo worked out the law of the likelihood ratio itself. With it they find relatively strong evidence for switching in quarterly growth [@qu2021]. The question stayed open for thirty years because the answer needed new mathematics, not new data.

::: practice What to report
- The stories you tried, with their first guesses and heights, and not only the winner.
- Average stays, in quarters. A state that lasts one quarter is an outlier with a name.
- Filtered chances for anything that claims to be a signal. Hindsight only for history.
- A test made for the number of states. Once the states have memory, a plain simulation can mislead as well [@qu2021].
:::

The same forward pass with a state that moves smoothly is the [Kalman filter](/lab/cointegration-vecm-state-space/#coint-state-space-guide).

=== code | mle-latent-recessions | Recessions, from one number a quarter
skills: mle.hidden-regimes
minutes: 12
level: advanced

Here is the whole machine: Hamilton's filter forwards, hindsight backwards, and averages weighted by the chances. The shaded bands are the official recessions. The estimate never uses them.

Before you run it, find the line in which a quarter learns from its future.

```python
from math import log
import numpy as np
import matplotlib.pyplot as plt
import statsmodels.api as sm

# United States, quarters from 1959 to 2009
d = sm.datasets.macrodata.load_pandas().data
growth = 100*np.log(d["realgdp"]).diff().to_numpy()[1:]
when = (d["year"] + (d["quarter"] - 1)/4).to_numpy()[1:]
n = len(growth)

def bell(m, s):
    z = (growth - m)/s
    return (np.exp(-0.5*z*z)/(s*np.sqrt(2*np.pi))).tolist()

def climb(m1, m2, s1, s2, one_spread, steps=60):
    p11, p22, first = 0.8, 0.9, 0.5
    for _ in range(steps):
        # the filter, forwards
        before, after, height, a = [], [], 0.0, first
        for f1, f2 in zip(bell(m1, s1), bell(m2, s2)):
            both = a*f1 + (1 - a)*f2
            height += log(both)
            before.append(a)
            after.append(a*f1/both)
            a = after[-1]*p11 + (1 - after[-1])*(1 - p22)
        # hindsight, backwards
        w, stay1, stay2 = after[:], 0.0, 0.0
        for t in range(n - 2, -1, -1):
            up1 = w[t + 1]/before[t + 1]
            up2 = (1 - w[t + 1])/(1 - before[t + 1])
            w[t] = after[t]*(p11*up1 + (1 - p11)*up2)
            stay1 += after[t]*p11*up1
            stay2 += (1 - after[t])*p22*up2
        w, v = np.array(w), 1 - np.array(w)
        now = m1, m2, p11, p22, height, np.array(after), w
        # averages, weighted by the chances
        first, p11, p22 = w[0], stay1/w[:-1].sum(), stay2/v[:-1].sum()
        m1, m2 = w @ growth/w.sum(), v @ growth/v.sum()
        e1, e2 = w @ (growth - m1)**2, v @ (growth - m2)**2
        s1, s2 = np.sqrt(e1/w.sum()), np.sqrt(e2/v.sum())
        if one_spread:
            s1 = s2 = np.sqrt((e1 + e2)/n)
    return now

story = climb(-0.5, 1.0, 0.8, 0.8, True)
# then try: story = climb(0.75, 0.8, 1.1, 0.4, False)
m1, m2, p11, p22, height, live, hindsight = story
print(f"state 1: {m1:.2f} %, stays {1/(1 - p11):.1f} quarters")
print(f"state 2: {m2:.2f} %, stays {1/(1 - p22):.1f} quarters")
print(f"log-likelihood {height:.1f}")
k = int(np.argmin(abs(when - 2008.25)))
print(f"spring of 2008: {live[k]:.0%} at the time, "
      f"{hindsight[k]:.0%} with hindsight")

# first and last quarter that hold a month of recession
official = [(1960.25, 1961.0), (1970.0, 1970.75), (1973.75, 1975.0),
            (1980.0, 1980.5), (1981.5, 1982.75), (1990.5, 1991.0),
            (2001.25, 2001.75), (2008.0, 2009.25)]
plt.figure(figsize=(6, 3.7))
for start, end in official:
    plt.axvspan(start, end + 0.25, color="C3", alpha=0.35, lw=0)
plt.plot(when, hindsight, color="C1")
plt.ylim(0, 1.02)
plt.ylabel("chance of state 1, with hindsight")
```

Seven of the eight bands are found. Nothing in the code knows what a recession is. It knows two centres, one spread and a tendency to stay. A quarter learns from its future in the second loop, where `w[t]` is made from `w[t + 1]`.

Now replace the story by the one in the comment. The line no longer follows the bands. State 1 becomes the wild economy. It holds every quarter until the middle of 1984. It returns for three quarters from the summer of 1990 and for eight around 2000, and is back from 2008 on.

```python check
found = [any(hindsight[(when >= a) & (when <= b)] > 0.5)
         for a, b in official]
assert found == [True]*6 + [False, True]
assert (round(m1, 2), round(m2, 2), round(height, 1)) == (-0.25, 1.02, -247.7)
assert (round(1/(1 - p11), 1), round(1/(1 - p22), 1)) == (4.4, 17.5)
assert (round(live[k], 2), round(hindsight[k], 2)) == (0.29, 0.83)
bands = np.zeros(n, bool)
for a, b in official:
    bands |= (when >= a) & (when <= b)
marked = hindsight > 0.5
assert (bands.sum(), marked.sum(), (bands & marked).sum()) == (35, 36, 31)
near = np.convolve(bands, [1, 1, 1], "same") > 0
assert near[marked].all()
mild = (when >= 2001.25) & (when < 2002)
assert list(growth[mild].round(2)) == [0.65, -0.27, 0.35]
assert round(hindsight[mild].max(), 2) == 0.46
def spreads(w):
    m = w @ growth/w.sum(), (1 - w) @ growth/(1 - w).sum()
    e = w @ (growth - m[0])**2, (1 - w) @ (growth - m[1])**2
    return np.sqrt([e[0]/w.sum(), e[1]/(1 - w).sum(), sum(e)/n]).round(2)
assert spreads(hindsight)[2] == 0.72
other = climb(0.75, 0.8, 1.1, 0.4, False)
m1, m2, p11, p22, height, live, hindsight = other
assert (round(m1, 2), round(m2, 2), round(height, 1)) == (0.75, 0.82, -237.8)
assert (round(1/(1 - p11)), round(1/(1 - p22))) == (25, 18)
assert list(spreads(hindsight)[:2]) == [1.10, 0.40], spreads(hindsight)
wild = when[(hindsight > 0.5) & (when > 1984.5)]
assert [((wild >= a) & (wild < b)).sum() for a, b in
        ((1990.5, 1991.5), (1999.75, 2001.75))] == [3, 8]
assert len(wild) == 11 + (when >= 2008).sum()
calm, years = hindsight < 0.5, (when >= 1984.5) & (when < 2008)
assert when[calm][0] == 1984.5
assert (calm[years].sum(), years.sum()) == (83, 94)
```

=== numeric | mle-latent-chance | A bad quarter, or a bad group?
skills: mle.hidden-regimes
minutes: 4
level: advanced

Slumps make up 6 % of quarters and stand around −1.0 % growth. Ordinary quarters stand around 0.9 %. Both groups have a spread of 0.75 and a normal law. This quarter output fell by 0.5 %. What is the chance, in per cent, that the quarter belongs to the slump?

answer: 23
tol: 1
unit: %
hint: Weigh each bell's height at −0.5 by the share of its group.
explain: The slump's bell is 4.6 times as tall at −0.5, but ordinary quarters are 16 times as common. So 0.048 stands against 0.165, which is 23 %.

```python check
import numpy as np
near, far = np.exp(-0.5*(0.5/0.75)**2), np.exp(-0.5*(1.4/0.75)**2)
slump, usual = 0.06*near, 0.94*far
assert round(near/far, 1) == 4.6 and round(0.94/0.06) == 16
assert (round(slump, 3), round(usual, 3)) == (0.048, 0.165)
answer = 100*slump/(slump + usual)
```

=== quiz | mle-latent-hindsight | A backtest that saw 2008 coming
skills: mle.hidden-regimes
minutes: 4
level: advanced

A fund fits a two-state model to returns from 1990 to 2020. Its backtest sells whenever the smoothed chance of the bad state passes one half. The strategy leaves the market in the first week of nearly every fall. What do you say?

- [ ] The model is good: two states describe returns better than one. :: It may be so, but that is not what the backtest shows.
- [x] Smoothed chances know the weeks that followed. :: So the strategy traded on the future. Only the filtered chance was known at the time.
- [ ] The threshold of one half is arbitrary and should be optimised. :: Any threshold on a hindsight series still looks ahead.
- [ ] It is fine as long as trading costs are subtracted. :: Costs do not take the future out of the signal.
hint: Which weeks went into the chance for a given week?
explain: Smoothing runs backwards over the whole record. Use the filter, and refit the parameters on past data only. Even a filtered chance leans on parameters that were estimated with the future.

=== multi | mle-latent-promise | What EM promises
skills: mle.em-algorithm
minutes: 4
level: advanced

The climb has stopped: the last step added less than 0.000001 to the log-likelihood. Which of these may you conclude? Choose every one that holds.

- [x] The log-likelihood is at least as high as at the first guess. :: No step can go down, so the climb as a whole cannot either.
- [ ] The estimate is close to the top. :: Steps are also tiny on a ledge, and near a top when most of the information is missing.
- [x] Another first guess may end somewhere higher. :: The climb is local. Where it ends depends on where it began.
- [ ] The chances can now be used as labels to compute standard errors. :: That pretends the labels were seen, and the errors come out too small.
hint: Ask what the proof used, and what it left out.
explain: The proof compares one step with the last. It says nothing about distance, about other hills, or about precision.

=== case | mle-latent-second | Is there a second group?
skills: mle.hidden-regimes
minutes: 8
level: advanced

A note for the board reads: "Growth has two regimes. The likelihood ratio is 6.5, above the 5 % value of 5.99 with two degrees of freedom."

| Law for 202 quarters of growth | Parameters | Log-likelihood |
|---|---|---|
| One normal | 2 | −260.25 |
| Two normals with one spread | 4 | −256.99 |
| One Student t | 3 | −255.92 |

step: What is wrong with the 5.99?
- [x] With one group the share is 0 and the second centre means nothing. :: So the usual theorem fails. It needs parameters inside their range, with a meaning in the smaller model.
- [ ] It should have one degree of freedom, as only the share is tested. :: The second centre vanishes too, but counting again does not repair the theorem.
- [ ] The likelihood ratio should not be doubled. :: Twice the difference is right: 2 × 3.26 = 6.52.
- [ ] Nothing: the models are nested. :: They are nested, but at the edge of the range, where the χ² law does not follow.
explain: A test needs to know how the ratio behaves when there is one group. The standard theorem does not cover this case.

step: How do you find the right reference?
- [x] Draw samples from the fitted single normal, fit both models to each, and compare. :: This shows how large the ratio gets when there is only one group.
- [ ] Use the 1 % value of the same table, to be safe. :: A stricter wrong table is still a wrong table.
- [ ] Shuffle the quarters and fit again. :: The mixture ignores the order, so shuffling changes nothing.
explain: In 6,000 such samples, each climbed from several first guesses, the ratio passes 6.52 in 5 of 100. So the p-value is 0.05 and not the table's 0.038: the note stands on the edge. Climb each sample from one guess only, and just 2 of 100 pass, because most of those climbs stop below the top. A reference must be climbed as carefully as the data.

step: What may the note say?
- [ ] The economy has two regimes, with 95 % confidence. :: Rejecting one normal law is not a proof of two groups.
- [ ] Not a word, as the test was simulated. :: A simulated reference is the sound one here.
- [x] One normal law is not enough. :: A single law with fatter tails beats it by 4.3 points for one parameter. It beats the two groups as well.
explain: Two groups are one way to make fat tails. A single law with fat tails is another, and here it fits better. A test against one normal cannot tell them apart. A model with memory could.

```python check
import numpy as np
import statsmodels.api as sm
from scipy.stats import t as student, norm, chi2
from scipy.optimize import minimize
d = sm.datasets.macrodata.load_pandas().data
g = 100*np.log(d["realgdp"]).diff().to_numpy()[1:]
one = norm.logpdf(g, g.mean(), g.std()).sum()
def f(q):
    return -student.logpdf(g, np.exp(q[2]), q[0], np.exp(q[1])).sum()
fine = dict(maxiter=3000, xatol=1e-8, fatol=1e-9)
fat = -minimize(f, [0.8, -0.3, 1.5], method="Nelder-Mead", options=fine).fun
assert (round(one, 2), round(fat, 2)) == (-260.25, -255.92), (one, fat)
assert round(2*(-256.986 - one), 2) == 6.52 and round(fat - one, 1) == 4.3
# fifty samples of one normal law, climbed from one guess and from seven
def ratio(Y, m1, m2, s, p, steps=200):
    for _ in range(steps):
        a = p*np.exp(-0.5*((Y - m1)/s)**2)
        w = a/(a + (1 - p)*np.exp(-0.5*((Y - m2)/s)**2))
        W = w.sum(1, keepdims=True)
        m1 = (w*Y).sum(1, keepdims=True)/W
        m2 = ((1 - w)*Y).sum(1, keepdims=True)/(202 - W)
        s2 = w*(Y - m1)**2 + (1 - w)*(Y - m2)**2
        s, p = np.sqrt(s2.mean(1, keepdims=True)), W/202
    both = (p*np.exp(-0.5*((Y - m1)/s)**2)
            + (1 - p)*np.exp(-0.5*((Y - m2)/s)**2))/s
    return 2*np.log(both).sum(1) + 202
Y = np.random.default_rng(1).normal(size=(50, 202))
Y = (Y - Y.mean(1, keepdims=True))/Y.std(1, keepdims=True)
single = ratio(Y, -3.17, 0.25, 1.14, 0.3)
many = np.max([ratio(Y, m*far, -m*near, 0.9, p) for m in (-1, 1)
               for far, near, p in ((2.5, 0.13, 0.05), (1.5, 0.26, 0.15),
                                    (3.5, 0.05, 0.015))] + [single], 0)
assert (many - single > 0.02).mean() > 0.5, (many - single > 0.02).mean()
assert round(chi2.sf(6.52, 2), 3) == 0.038
assert round(chi2.ppf(0.95, 2), 2) == 5.99
```
