---
course: panel
module: panel-pooled-bias
title: 2 · Pooled OLS and its bias
summary: The pooled slope is a mixture of two comparisons, with weights you can compute. When the unit effects lean on x it is wrong by a known amount, and more data do not help.
---

=== read | panel-pooled-bias-01 | The pooled line is a mixture
skills: panel.pooled-bias, panel.panel-structure
minutes: 6
level: applied

Module 1 left a number without an owner. In logarithms, investment rises with plant by 0.88 between Grunfeld's eleven firms and by 0.34 inside them. Put all 220 rows into one regression and it says 0.71. Where does 0.71 come from?

It is an average of the other two. And you can compute its weights without looking at investment at all.

Of the variation of plant, 69 % lies between the firms and 31 % inside them. Now multiply:

$$
0.69 \times 0.88 \;+\; 0.31 \times 0.34 \;=\; 0.71.
$$

::: statement The pooled slope
Let $S_B = T\sum_i (\bar x_i - \bar x)^2$ and $S_W = \sum_{i,t}(x_{it} - \bar x_i)^2$ be the between and the within part of the variation of $x$. The slope of a least-squares line through all $nT$ rows is

$$ {#eq:mix}
b_P = s\,b_B + (1-s)\,b_W, \qquad s = \frac{S_B}{S_B + S_W}.
$$

This is arithmetic. It holds in every balanced panel, whatever the truth is.
:::

::: proof Three lines
The pooled slope is $\sum (x_{it}-\bar x)(y_{it}-\bar y)$ over $\sum (x_{it}-\bar x)^2$. Module 1 split every such sum into a between part and a within part. Above the line the two parts are $S_B b_B$ and $S_W b_W$, because that is how the two slopes were defined. Below the line they are $S_B$ and $S_W$. Divide.
:::

Look at what the weights know. They know where $x$ moves. They do not know which comparison is clean, and they do not know which one you asked for.

::: example Two regressions on the same firms
| Investment on | Share of $x$ between firms | Between | Within | Pooled |
|---|---|---|---|---|
| plant | 69 % | 0.88 | 0.34 | 0.71 |
| market value | 96 % | 1.00 | 0.91 | 1.00 |

All in logarithms. In the second row the pooled slope repeats the between slope to two digits. The years inside the firms have 4 % of the vote.
:::

The second row is the common case. Think of schooling, institutions, the size of a hospital, the wealth of a town. Much of what economists put on the right-hand side differs a lot between units and moves slowly inside them. A pooled regression on such an $x$ is a cross-section, with every unit written down $T$ times.

::: pitfall Eight thousand rows, two hundred facts
A study follows 200 regions for forty years and reports 8,000 observations. If 98 % of the variation of $x$ lies between regions, its slope rests on 200 points. The ordinary standard error believes in 8,000. [Module 5](/lab/panel-fixed-random-effects/#panel-inference-idea) counts how many facts are really there.
:::

## When a mixture is what you want

If both comparisons measure the same $\beta$, mixing them is thrift: two measurements are better than one. That happens when the unit effects $\alpha_i$ have nothing to do with $x$. [Module 4](/lab/panel-fixed-random-effects/#panel-random-effects-01) then finds the best mixture.

If the unit effects do lean on $x$, the between slope measures something else, and the mixture carries it into your answer. The next lessons say how much.

::: practice Three slopes in one line
- Print between, within and pooled beside each other, and the share $s$.
- If the three agree, say so. It is a finding.
- If they do not, the pooled slope is nobody's effect. Do not report it as one.
- Write the number of units next to the number of rows.
:::

```python check
import numpy as np
import statsmodels.api as sm
g = sm.datasets.grunfeld.load_pandas().data
y, firm = np.log(g["invest"]), g["firm"]
def parts(x):
    xa, ya = (v.groupby(firm).transform("mean") for v in (x, y))
    B, W, P = xa - x.mean(), x - xa, x - x.mean()
    sl = lambda a, b: (a*b).sum()/(a*a).sum()
    s = (B*B).sum()/(P*P).sum()
    b = sl(B, ya - y.mean()), sl(W, y - ya), sl(P, y - y.mean())
    assert np.isclose(s*b[0] + (1 - s)*b[1], b[2])
    return [round(v, 2) for v in (s, *b)]
assert parts(np.log(g["capital"])) == [0.69, 0.88, 0.34, 0.71]
assert parts(np.log(g["value"])) == [0.96, 1.00, 0.91, 1.00]
assert round(0.69*0.88 + 0.31*0.34, 2) == 0.71
```

=== code | panel-pooled-bias-02 | Surer and surer of the wrong number
skills: panel.pooled-bias
minutes: 8
level: applied

Here is a market whose law is known, because it is simulated. Inside any firm, one more unit of advertising adds 0.70 to sales. But firms that sell little advertise the most: for each unit a firm usually spends, its own level of sales is lower by 1.25.

You collect twelve years of 8 firms, then of 40, of 200, of 1,000. What happens to the two 95 % intervals?

```python
import numpy as np
import matplotlib.pyplot as plt

rng = np.random.default_rng(5)
T, truth = 12, 0.70

def market(n):
    # what each firm usually spends, and its own level of sales
    usual = rng.uniform(1.5, 9.5, n)
    level = 12.6 - 1.25*usual + 0.62*rng.normal(size=n)
    x = usual[:, None] + 0.56*rng.normal(size=(n, T))
    y = level[:, None] + truth*x + 0.34*rng.normal(size=(n, T))
    return x, y

def line(x, y):
    # slope, and an error that lets the years of a firm be related
    b = (x*y).sum()/(x*x).sum()
    firms = (x*(y - b*x)).sum(1)
    n = len(firms)
    return b, np.sqrt((firms**2).sum()*n/(n - 1))/(x*x).sum()

sizes = (8, 40, 200, 1000)
plt.figure(figsize=(6, 3.7))
for k, n in enumerate(sizes):
    x, y = market(n)
    print(f"{n:,} firms, {n*T:,} rows")
    pooled = line(x - x.mean(), y - y.mean())
    within = line(x - x.mean(1, keepdims=True),
                  y - y.mean(1, keepdims=True))
    for name, (b, se), c in (("pooled", pooled, "C2"),
                             ("within", within, "C1")):
        lo, hi = b - 1.96*se, b + 1.96*se
        print(f"  {name} {b:5.2f}, from {lo:.2f} to {hi:.2f}")
        plt.plot([lo, hi], [k, k], color=c, lw=4,
                 label=name if k == 0 else None)
plt.axvline(truth, color="C3", ls=":", label="the truth")
plt.legend()
plt.yticks(range(4), [f"{n:,}" for n in sizes])
plt.ylabel("firms")
plt.xlabel("slope of sales on advertising, 95 % interval")
```

Both intervals shrink. The within interval closes in on 0.70. The pooled one closes in on −0.48, and the next lesson shows where that number comes from. With 1,000 firms it runs from −0.51 to −0.48, far on the wrong side of zero.

Nothing is wrong with the standard errors. They let the years of a firm be related, as [module 5](/lab/panel-fixed-random-effects/#panel-inference-idea) asks. From 40 firms on, each interval holds its own limit about as often as it promises. (Eight are few. Their pooled interval misses −0.48, as 16 of 100 such intervals do.) But a standard error only measures how much the answer would change in another sample from the same world. It is silent about whether you asked the right question. **More data make you surer. They do not make you right.**

```python check
assert (round(pooled[0], 2), round(within[0], 2)) == (-0.49, 0.71)
assert [round(pooled[0] + s*1.96*pooled[1], 2) for s in (-1, 1)] == [-0.51, -0.48]
assert pooled[0] + 50*pooled[1] < 0 < within[0] - 50*within[1]
goal = 0.70 - 1.25*(8**2/12)/(8**2/12 + 0.56**2)
assert round(goal, 2) == -0.48
def holds(n, R):
    # how often each of the two intervals holds its own limit
    got = []
    for _ in range(R):
        x, y = market(n)
        p = line(x - x.mean(), y - y.mean())
        w = line(x - x.mean(1, keepdims=True), y - y.mean(1, keepdims=True))
        got.append((abs(p[0] - goal) < 1.96*p[1], abs(w[0] - truth) < 1.96*w[1]))
    return np.mean(got, 0)
assert abs(holds(8, 1500)[0] - 0.84) < 0.03
rng = np.random.default_rng(5)
x, y = market(8)
p = line(x - x.mean(), y - y.mean())
assert p[0] - 1.96*p[1] > goal + 0.05  # the first interval of the picture
assert min(*holds(40, 500), *holds(200, 300)) > 0.90
```

=== read | panel-pooled-bias-03 | How wrong, and in which direction
skills: panel.pooled-bias
minutes: 7
level: applied
figure: panel/slide

Towns with more police have more burglaries. Do police officers cause burglary? No: a town that is burgled a great deal hires officers. The level of the town and the size of its police force move together. That is enough to turn the sign of a slope.

You do not need to know the levels to say which way the pooled slope is bent. You need one sentence about the world, and then a formula.

## The lean

Let $\mu_i$ be what unit $i$ *usually* shows: $x_{it} = \mu_i + w_{it}$, where $w_{it}$ is the movement around it. Now draw the best line of the level on the usual value,

$$ {#eq:lean}
\alpha_i = c + \gamma\,\mu_i + a_i, \qquad \Cov(a_i, \mu_i) = 0.
$$

Such a line always exists, so this assumes nothing. Its slope $\gamma$ is the **lean**: how much higher the level is where $x$ is usually higher by one. In the police story $\gamma$ is positive. In the market of the last lesson it is −1.25.

::: statement The bias of the pooled slope
Let $y_{it} = \alpha_i + \beta x_{it} + \varepsilon_{it}$ with independent units and $\E[\varepsilon_{it} \mid x_{i1}, \dots, x_{iT}, \alpha_i] = 0$. Let $x_{it} = \mu_i + w_{it}$, where $w_{it}$ moves from year to year, has mean zero and is unrelated to $\mu_i$ and $\alpha_i$. Write $\sigma_\mu^2$ and $\sigma_w^2$ for the two variances. As the number of units grows,

$$ {#eq:bias}
b_W \pto \beta, \qquad b_P \pto \beta + \gamma\,\frac{\sigma_\mu^2}{\sigma_\mu^2 + \sigma_w^2}.
$$

The bias is the lean times the share of $x$ that lies between units. Neither $n$ nor $T$ appears in it.
:::

::: proof Omitted variables, with a face
With many units the pooled slope settles at $\Cov(x_{it}, y_{it})/\Var(x_{it})$. Put the model in. The error is unrelated to $x$, so what remains is $\beta + \Cov(x_{it}, \alpha_i)/\Var(x_{it})$.

By [eq:lean], $\Cov(x_{it}, \alpha_i) = \Cov(\mu_i + w_{it},\; c + \gamma\mu_i + a_i) = \gamma\sigma_\mu^2$, because $w_{it}$ is unrelated to the level and $a_i$ to $\mu_i$. And $\Var(x_{it}) = \sigma_\mu^2 + \sigma_w^2$.

In the within slope the level has been subtracted. What is left of $b_W - \beta$ is the average product of $x_{it} - \bar x_i$ and $\varepsilon_{it}$, over a positive number. That product has mean zero, because the error is unrelated to $x$ in every period.
:::

It is the omitted-variable formula that [the course on least squares](/lab/ordinary-least-squares/#ols-controls-leftover) teaches in full. The missing variable is the unit itself.

## One sign decides

| Slope of | Why the level leans | Lean | The pooled slope is |
|---|---|---|---|
| crime on police | towns with much crime hire officers | + | too high |
| sales on advertising | weak sellers advertise | − | too low |
| pay on schooling | those who would earn well anyway stay longer | + | too high |
| health on medicine | the ill take it | − | too low |

::: example The market, by hand
There $\beta = 0.70$ and $\gamma = -1.25$. The usual spending of the firms is spread evenly from 1.5 to 9.5, which has variance $8^2/12 = 5.33$. The movement inside a firm has variance $0.56^2 = 0.31$. So 94 % of $x$ lies between firms, and the pooled slope settles at $0.70 - 1.25 \times 0.94 = -0.48$. The thousand simulated firms said −0.49.
:::

You can even see the lean in your own data. If nothing else bends either slope, the gap $b_B - b_W$ is an estimate of it. (There is a factor between them, which is close to one when $x$ hardly moves inside a unit.) In Grunfeld's table the gap is $0.88 - 0.34 = 0.54$. So a firm with one per cent more plant has a level of investment that is half a per cent higher. That half has nothing to do with adding plant.

::: pitfall Year dummies do not help
A dummy for each year removes what all units share in that year. The level of a unit is what it does *not* share. So the pooled slope with year dummies has the same illness, and the table looks more careful than it is.
:::

::: practice Say the sign before you run it
- Ask who usually has a high $x$, and whether these units would have a high $y$ anyway. Write down the sign of the bias.
- Run pooled and within. The gap should have the sign you wrote down. If it does not, you have learned something about your units.
- Then write: "The pooled slope is −0.48 and the within slope 0.70. Weak sellers advertise more, and that hides the effect."
:::

```python check
share = (8**2/12)/(8**2/12 + 0.56**2)
assert (round(8**2/12, 2), round(0.56**2, 2), round(share, 2)) == (5.33, 0.31, 0.94)
assert round(0.70 - 1.25*share, 2) == -0.48
assert round(0.88 - 0.34, 2) == 0.54
```

=== interactive | panel-pooled-bias-04 | Lean on it, and spread them out
skills: panel.pooled-bias
minutes: 6
level: applied
param: lean | The lean γ of the levels on usual x | −2 to 2 by 0.25 | −1.25
param: spread | How far apart the firms usually are | 0 to 3 by 0.25 | 2

Eight firms, twelve years, and a true slope of 0.70 inside each of them. The lean tilts their levels. The spread moves them apart along $x$.

Find two ways to cure the pooled line. Then look for a lean that hides the effect completely, so that the rule says 0.00.

```python
import numpy as np
import matplotlib.pyplot as plt

rng = np.random.default_rng(43)
lean, spread, n, T, truth = {{lean}}, {{spread}}, 8, 12, 0.70

# eight firms, evenly spaced, "spread" is their standard deviation
usual = 5 + spread*np.linspace(-1.53, 1.53, n)
level = 6 + lean*(usual - 5) + 0.3*rng.normal(size=n)
x = usual[:, None] + 0.56*rng.normal(size=(n, T))
y = level[:, None] + truth*x + 0.34*rng.normal(size=(n, T))

def slope(a, b):
    return (a*b).sum()/(a*a).sum()

xa, ya = x.mean(1, keepdims=True), y.mean(1, keepdims=True)
within = slope(x - xa, y - ya)
pooled = slope(x - x.mean(), y - y.mean())
share = spread**2/(spread**2 + 0.56**2)
print(f"{share:.0%} of x lies between the firms")
print(f"the rule says  {truth + lean*share:5.2f}")
print(f"pooled slope   {pooled:5.2f}")
print(f"within slope   {within:5.2f}")

plt.figure(figsize=(6, 3.7))
plt.plot(x.T, y.T, "o", ms=3, color="C0", alpha=0.6)
for i in range(n):
    ends = np.array([x[i].min(), x[i].max()])
    plt.plot(ends, ya[i] + within*(ends - xa[i]), color="C1")
ends = np.array([x.min(), x.max()])
plt.plot([], [], color="C1", label="inside each firm")
plt.plot(ends, y.mean() + pooled*(ends - x.mean()), color="C2", lw=2.4,
         label="pooled")
plt.legend()
plt.xlabel("advertising")
plt.ylabel("sales")
```

With no lean, the levels scatter without a pattern and the pooled line is right on average. With no spread, the firms all spend alike, and a lean has nothing to hold on to. The bias needs both.

The lines inside the firms never turn, whatever you do.

=== quiz | panel-pooled-bias-05 | More officers, more burglaries
skills: panel.pooled-bias
minutes: 4
level: applied

Three hundred towns are followed for ten years. Pooled over all rows, one more officer per thousand people goes with 0.4 *more* burglaries. Inside the towns, it goes with 0.2 *fewer*. What is the best reading?

- [ ] Officers cause burglaries in large towns and prevent them in small ones. :: Nothing here splits the towns by size. One story about the levels explains both numbers.
- [ ] The truth lies in between, near +0.1. :: The pooled slope is itself a mixture that contains the within slope. Averaging the two again brings back the bias.
- [ ] The inside slope is less reliable: it ignores the differences between towns. :: It ignores them on purpose. They are where the trouble is.
- [x] Towns with many burglaries hire more officers. :: The level leans on the size of the force. The pooled slope shows that as well, so its between part has the wrong sign.
hint: Which towns usually have a large force, and why?
explain: The lean is positive: a town with a high level of burglary has a large force. So the pooled slope is too high, here by 0.6, and that is enough to turn its sign.

=== fillblank | panel-pooled-bias-06 | The direction of the mistake
skills: panel.pooled-bias
minutes: 3
level: applied

Hospitals that treat the most difficult cases also have the most nurses. You pool ten years of 150 hospitals and regress survival on nurses. The slope you get is too ___.

lead: The level of a hospital is its survival rate with an average number of nurses.
accept: low | small | flat | negative | little
hint: Is survival usually high or low where there are many nurses?
explain: Difficult cases mean a low level of survival, and these hospitals have many nurses. So the lean is negative and the pooled slope is too low. It can even say that nurses harm.
