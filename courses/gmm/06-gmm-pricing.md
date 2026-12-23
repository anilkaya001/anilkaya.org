---
course: gmm
module: gmm-pricing
title: 6 · Pricing kernels
summary: One moment condition prices every asset, and ninety years of stock returns fit it only for a person nobody has met.
---

=== read | gmm-pricing-kernel | Money is worth most when you have least
skills: gmm.pricing-kernel
minutes: 9
level: advanced
figure: gmm-hands/kernel

Two tickets are for sale. Next year is a slump or a boom, with even chances. The first ticket pays 100 in the slump and nothing in the boom. The second pays 100 in the boom and nothing in the slump. Both pay 50 on average. Which one costs more?

The first, by far. In the slump everybody is short of money, and that is when it pays. Here are the prices for a buyer whose consumption falls by 4 % in a slump and rises by 8 % in a boom.

| | Slump ticket | Boom ticket |
|---|---|---|
| Pays on average | 50 | 50 |
| Price today | 59.5 | 33.0 |
| Average return | −16 % | +51 % |

Nobody was fooled. People buy fire insurance too, and it loses money on average. A premium is not a reward for risk. It is a reward for bad timing.

## One equation for every price

::: statement The pricing kernel
Someone consumes $c_t$ today and $c_{t+1}$ tomorrow, and can buy a little more or less of any asset. Tomorrow counts $\delta$ times as much as today. The utility $u$ is increasing and smooth. At her best plan every gross return $R$ satisfies

$$ {#eq:kernel}
\E[\,q\,R\,] = 1, \qquad q = \delta\,\frac{u'(c_{t+1})}{u'(c_t)},
$$

given all that is known today. For a riskless return $R_f$ and any other return this means

$$ {#eq:premium}
\E[R] - R_f = -\,\frac{\Cov(q, R)}{\E[q]}.
$$

With $u'(c) = c^{-\gamma}$ and growth $g = c_{t+1}/c_t$ the kernel is $q = \delta\, g^{-\gamma}$.
:::

The kernel $q$ is large in the states where money is dear. For the two tickets take a fear of $\gamma = 5$ and a patience of $\delta = 0.97$. Then $q$ is 1.19 in the slump and 0.66 in the boom. A ticket that pays 100 with a chance of one half costs 50 times that. (The picture beside the text draws $q$ for every fear. Without fear both tickets cost 48.5.)

So an asset that pays when $q$ is large has a high price and a low return. An asset that swings wildly but has nothing to do with $q$ earns no premium at all.

::: proof One dollar more, one dollar less
Take one dollar from today's spending and buy the asset. Today this costs $u'(c_t)$. Tomorrow it brings $\delta\, u'(c_{t+1})R$. If the second were larger on average, she would buy more, and if it were smaller, less. At the best plan they are equal:

$$
u'(c_t) = \E\big[\,\delta\,u'(c_{t+1})\,R\,\big].
$$

Divide by $u'(c_t)$, which is known today, and you have [eq:kernel].

A riskless return is a constant, so $R_f = 1/\E[q]$. For any other return, $1 = \E[qR] = \E[q]\E[R] + \Cov(q, R)$. Divide by $\E[q]$ and take $R_f$ to the other side.
:::

In the books the kernel is called $m$ or $M$. Here $m$ is taken by the moments, so it is $q$.

## Why this belongs to GMM

Equation [eq:kernel] holds *given what is known today*. So the error $qR - 1$ has mean zero whatever the news $z$ was, and

$$
\E[\,(qR - 1)\,z\,] = 0
$$

is a moment condition for every piece of news. That is where the saver of [module 5](/lab/generalized-method-of-moments/#gmm-weak-idea) came from. Hansen and Singleton used it in 1982 to estimate fear and patience straight from data, without solving a model of the whole economy [@hansensingleton1982]. Nobody had to say how consumption is distributed.

::: aside Two kinds of odds
Divide each ticket price by the price of both together, 92.5. You get 64 % for the slump and 36 % for the boom. These look like chances, and markets quote them as such. But the true chance of a slump was 50 %. The other 14 points are the price of its bad timing. Every probability that is read from option prices is of this first kind, and [a course of its own](/lab/option-implied-information/#implied-premium-idea) is about the gap between the two. The page [Strategy](/flows/strategy/) prints both side by side.
:::

::: practice Read an asset by its timing
- Ask first when it pays, and only then how much.
- Do not call a fund bad because it returns less than a bill. Ask what it does in the worst year.
- A premium for a risk that touches nobody's spending needs another explanation: a cost, a tax, a limit on trading, or luck.
:::

```python check
fear, patience = 5, 0.97
assert round(patience*0.96**-fear, 2) == 1.19
assert round(patience*1.08**-fear, 2) == 0.66
slump = patience*50*0.96**-fear
boom = patience*50*1.08**-fear
assert (round(slump, 1), round(boom, 1)) == (59.5, 33.0)
assert (round(100*(50/slump - 1)), round(100*(50/boom - 1))) == (-16, 51)
both = slump + boom
assert round(both, 1) == 92.5
assert (round(100*slump/both), round(100*boom/both)) == (64, 36)
```

=== interactive | gmm-pricing-cup | The cup, and the path that walks around it
skills: gmm.volatility-bounds
minutes: 7
level: advanced
param: fear | Fear of a bad year γ | 0 to 40 by 1 | 2
param: patience | Patience δ, what next year is worth today | 0.9 to 1.1 by 0.01 | 0.99
param: spread | Spread of consumption growth, % a year | 1 to 9 by 0.2 | 3.6

Two assets, American stocks and bills, have paid what they paid from 1889 to 1978. Any kernel that prices both must lie inside the cup. The line is the simple kernel $q = \delta g^{-\gamma}$ for every fear from 0 to 40, and the dot is yours.

Raise the fear slowly. Before you do, say in which direction the dot will move first. Then find out what enters the cup sooner: more fear, or a wilder economy.

```python
import numpy as np
import matplotlib.pyplot as plt

# Mehra and Prescott, table 1: real yearly returns of stocks and bills
mean = np.array([1.0698, 1.0080])
stocks, bills, gap = 0.1654, 0.0567, 0.1667
both = (stocks**2 + bills**2 - gap**2)/2
cov = np.array([[stocks**2, both], [both, bills**2]])

def needed(a):
    # the least spread of a kernel with mean a that prices both
    miss = 1 - np.multiply.outer(a, mean)
    return np.sqrt((miss @ np.linalg.inv(cov)*miss).sum(-1))

# variance of log growth
s = np.log(1 + ({{spread}}/100/1.0183)**2)
m = np.log(1.0183) - s/2

def kernel(fear):
    a = {{patience}}*np.exp(-fear*m + fear**2*s/2)
    return a, a*np.sqrt(np.exp(fear**2*s) - 1)

a = np.linspace(0.78, 1.12, 200)
plt.figure(figsize=(6, 3.7))
plt.fill_between(a, needed(a), 3, color="C0", alpha=0.25)
plt.plot(a, needed(a), color="C0")
plt.plot(*kernel(np.linspace(0, 40, 200)), color="C1")
x, y = kernel({{fear}})
# beyond the picture the dot waits at its edge
seen = np.clip(x, 0.78, 1.12), min(y, 2.2)
plt.plot(*seen, "o", color="C2", ms=9)
plt.xlim(0.78, 1.12)
plt.ylim(0, 2.2)
plt.text(0.985, 1.75, "prices both", ha="center")
plt.xlabel("mean of the kernel")
plt.ylabel("spread of the kernel")
place = "inside the cup" if y >= needed(x) else "outside"
print(f"mean {x:.3f}, spread {y:.2f}")
print(f"needed there {needed(x):.2f}: {place}")
print(f"riskless rate {100/x - 100:.1f} %, in the data 0.8 %")
if seen != (x, y):
    print("the dot waits at the edge of the picture")
```

The dot goes left before it goes up. A fearful person in a growing economy wants to spend some of tomorrow's plenty today, so only a high interest rate keeps her from borrowing. That is a low mean of the kernel. The cup asks for a mean close to 0.99, because bills have paid so little.

A wilder economy alone does not get in: at a fear of 2 even a spread of 9 % stays outside. More fear alone does, but in the calm economy of those ninety years it takes 25. Together they are quick: with growth twice as wild, 7.2 % instead of 3.6, a fear of 6 is enough. Every unit of fear then moves the kernel more. And people who dread a bad year save for it, which brings the interest rate down.

```python check
def inside(g, wild, patience=0.99):
    s = np.log(1 + (wild/100/1.0183)**2)
    m = np.log(1.0183) - s/2
    a = patience*np.exp(-g*m + g*g*s/2)
    return a*np.sqrt(np.exp(g*g*s) - 1) >= needed(a), 100/a - 100
first = lambda wild: next(g for g in range(41) if inside(g, wild)[0])
assert first(3.6) == 25 and first(7.2) == 6
assert inside(6, 7.2)[1] < 2 < inside(25, 3.6)[1]
assert not any(inside(2, wild)[0] for wild in np.arange(1, 9.1, 0.2))
```

=== read | gmm-pricing-puzzle | Six points a year
skills: gmm.volatility-bounds, gmm.pricing-kernel
minutes: 11
level: advanced

From 1889 to 1978 American stocks returned 6.98 % a year after inflation, and safe short-term paper 0.80 %. The gap is 6.18 points. Even with the swings that eat into compound growth, a dollar in stocks grows to about 150 in ninety years. A dollar in safe paper grows to 2.

| Yearly, 1889 to 1978 | Mean | Standard deviation |
|---|---|---|
| Growth of consumption a person | 1.83 | 3.57 |
| Return on safe paper | 0.80 | 5.67 |
| Return on stocks | 6.98 | 16.54 |
| The gap | 6.18 | 16.67 |

Mehra and Prescott asked in 1985 how large a gap the simple kernel can explain [@mehraprescott1985]. Their answer was 0.35 points. You will rebuild their economy in the next lesson. First, a shortcut that needs no economy at all.

::: statement The least a kernel must move
Let $R^e$ be the difference of two returns, and let $q$ price both of them, with $\E[q] > 0$. Then

$$ {#eq:hj}
\frac{\sigma(q)}{\E[q]} \;\ge\; \frac{\abs{\E[R^e]}}{\sigma(R^e)} .
$$

More generally, let $R$ hold several gross returns with means $\mu$ and an invertible covariance matrix $\Sigma$. Then every $q$ with mean $a$ that prices them all has

$$ {#eq:cup}
\sigma^2(q) \;\ge\; (\mathbf 1 - a\mu)'\,\Sigma^{-1}(\mathbf 1 - a\mu),
$$

where $\mathbf 1$ is a column of ones.
:::

This is the bound of Hansen and Jagannathan [@hansenjagannathan1991]. Plotted against the mean $a$, the right side of [eq:cup] is a cup.

::: proof A correlation is at least minus one
Both returns are priced, so $\E[qR^e] = 0$. That is $\E[q]\E[R^e] = -\Cov(q, R^e) = -\rho\,\sigma(q)\,\sigma(R^e)$, with a correlation $\rho$ between −1 and 1. Take absolute values and divide.

For the cup, look for the calmest kernel with mean $a$. Try one that is linear in the returns, $q^* = a + b'(R - \mu)$. It must satisfy $\E[q^*R] = \mathbf 1$, that is $a\mu + \Sigma b = \mathbf 1$, so $b = \Sigma^{-1}(\mathbf 1 - a\mu)$. Its variance is $b'\Sigma b$, the right side of [eq:cup].

Any other $q$ with mean $a$ that prices the returns has the same covariances with them. So $q - q^*$ is uncorrelated with every return, and therefore with $q^*$. Then $\Var(q) = \Var(q^*) + \Var(q - q^*)$, which is never smaller.
:::

The proof has done something else on the way. It built a kernel out of the returns alone, with no person and no utility in it. **So there is always some kernel. A model is a claim about which one.**

## What the bound asks of a person

In the table the gap is 0.37 standard deviations. So the kernel must move by at least 37 % of its mean. Consumption moves by only 3.6 % a year, and $q = \delta g^{-\gamma}$ has a relative spread of about $\gamma$ times that. So $\gamma$ must be above 10.

Is that much? Ask what such a person would pay to be spared a coin toss that moves her income by 10 % either way. With $\gamma = 2$ it is 1 % of her income. With $\gamma = 10$ it is 4.4 %, and with $\gamma = 25$ it is 7.4 %, three quarters of all she could lose.

Suppose you accept that. Then look at her other choice.

| Fear γ | Mean of q | Spread of q | Spread needed there | Riskless rate |
|---|---|---|---|---|
| 1 | 0.973 | 0.03 | 0.45 | 2.7 % |
| 2 | 0.958 | 0.07 | 0.65 | 4.4 % |
| 5 | 0.921 | 0.16 | 1.27 | 8.6 % |
| 10 | 0.884 | 0.32 | 1.93 | 13.2 % |
| 25 | 0.938 | 1.01 | 0.98 | 6.6 % |

Patience is 0.99 in every row. With a fear of 10 the riskless rate has to be 13 %, and it was 0.8 %. So there are two puzzles, and up to a fear of 14 curing the first makes the second worse. Only near 28 is the rate back at 2 %. Weil named the second one the riskfree rate puzzle [@weil1989]. The cup shows both at once: the path must climb, and it must not drift to the left.

::: pitfall A bound is generous
The bound gives the model the best luck there is, a correlation of −1 between the kernel and the gap. If the correlation is −0.4, the kernel must move by 0.37/0.4 = 93 % of its mean. And the 0.37 is an estimate. The gap has a standard error of 1.76 points, so ninety years leave it anywhere between 2.7 and 9.6.
:::

::: practice With your own assets
- Compute the largest ratio of mean to spread that any mix of your excess returns gives. That is the least a kernel must move, as a share of its mean.
- Draw the cup, and put your model's kernel into the same picture before you test anything.
- Give the bound a standard error. A ratio from $T$ independent years is uncertain by about $1/\sqrt T$.
:::

```python check
import numpy as np
def grown(m, s):
    return np.exp(90*(np.log(m) - np.log(1 + (s/m)**2)/2))
assert 145 < grown(1.0698, 0.1654) < 155
assert round(grown(1.0080, 0.0567)) == 2
M, s = 1.0183, 0.0357
v = np.log(1 + (s/M)**2)
mu = np.log(M) - v/2
m = np.array([1.0698, 1.0080])
c = (0.1654**2 + 0.0567**2 - 0.1667**2)/2
S = np.linalg.inv(np.array([[0.1654**2, c], [c, 0.0567**2]]))
def needed(a):
    return np.sqrt((1 - a*m) @ S @ (1 - a*m))
told = {1: (0.973, 0.03, 0.45, 2.7), 2: (0.958, 0.07, 0.65, 4.4),
        5: (0.921, 0.16, 1.27, 8.6), 10: (0.884, 0.32, 1.93, 13.2),
        25: (0.938, 1.01, 0.98, 6.6)}
for g, row in told.items():
    a = 0.99*np.exp(-g*mu + g*g*v/2)
    q = a*np.sqrt(np.exp(g*g*v) - 1)
    got = (round(a, 3), round(q, 2), round(needed(a), 2),
           round(100/a - 100, 1))
    assert got == row, (g, got)
assert round(6.18/16.67, 2) == 0.37 and 0.37/0.0357 > 10
assert round(0.3707/0.4, 2) == 0.93
assert (round(6.18 - 1.96*1.76, 1), round(6.18 + 1.96*1.76, 1)) == (2.7, 9.6)
def pays(g):
    p = 1 - g
    return 100*(1 - (0.9**p/2 + 1.1**p/2)**(1/p))
assert [round(pays(g), 1) for g in (2, 10, 25)] == [1.0, 4.4, 7.4]
rate = [100/(0.99*np.exp(-g*mu + g*g*v/2)) - 100 for g in range(41)]
assert np.argmax(rate) == 14 and round(rate[28]) == 2
```

=== code | gmm-pricing-ninety | Rebuild the economy of 1985
skills: gmm.pricing-kernel
minutes: 11
level: advanced

Here is Mehra and Prescott's economy. Consumption grows by 5.4 % in a good year and falls by 1.8 % in a bad one, and good and bad years alternate a little. That matches the mean, the spread and the memory of ninety years. A stock is a claim to all future consumption.

The code goes through every fear from 0 to 10 and every patience below 1. It keeps those with a riskless rate between 0 and 4 %. How large a gap do you expect it to find?

```python
import numpy as np
import matplotlib.pyplot as plt

growth = [1.018 + 0.036, 1.018 - 0.036]
chance = [[0.43, 0.57], [0.57, 0.43]]
fear = np.linspace(0, 10, 101)[:, None]
patience = np.linspace(0.5, 0.9995, 1000)[None, :]

# value[i][j]: what next year's harvest in state j is worth in state i
value = [[patience*chance[i][j]*growth[j]**(1 - fear)
          for j in (0, 1)] for i in (0, 1)]
(a, b), (c, d) = value
det = (1 - a)*(1 - d) - b*c
# the price of all future harvests, for each unit of this year's
price = [((a + b)*(1 - d) + b*(c + d))/det,
         ((c + d)*(1 - a) + c*(a + b))/det]

stock = sum(chance[i][j]*growth[j]*(price[j] + 1)/price[i]
            for i in (0, 1) for j in (0, 1))/2
bill = sum(1/(patience*sum(chance[i][j]*growth[j]**-fear
                           for j in (0, 1))) for i in (0, 1))/2
rate, gap = 100*(bill - 1), 100*(stock - bill)

fits = (det > 0) & (a < 1) & (d < 1) & (rate >= 0) & (rate <= 4)
best = np.where(fits, gap, -1)
i, j = np.unravel_index(best.argmax(), best.shape)
print(f"largest gap {best[i, j]:.2f} points a year,")
print(f"with fear {fear[i, 0]:.1f} "
      f"and patience {patience[0, j]:.3f}")
print("in the data 6.18")

edges = np.linspace(0, 4, 21)
top = [best[(rate >= lo) & (rate < hi)].max()
       for lo, hi in zip(edges[:-1], edges[1:])]
plt.figure(figsize=(6, 3.7))
plt.fill_between((edges[:-1] + edges[1:])/2, 0, top, color="C1")
plt.errorbar(0.80, 6.18, xerr=0.60, yerr=1.76, fmt="o", color="C2")
plt.text(1.6, 6.1, "the United States, 1889 to 1978", color="C2")
plt.text(2.3, 0.6, "all that the model can do", color="C1")
plt.xlim(0, 4.2)
plt.ylim(0, 9)
plt.xlabel("riskless rate, % a year")
plt.ylabel("gap between stocks and bills")
```

The code finds 0.36, and the paper of 1985 printed 0.35. The bars around the point are one standard error of the data, and the model's best lies more than three of them below.

Two repairs suggest themselves. Let the fear go up, with patience below 1. Up to 30 nothing changes, because the riskless rate runs away first. From 31 on the dread of bad years brings the rate back, and the gap jumps to 12 points and more, twice what the data show.

Or let patience pass 1. With a fear of 18.4 and a patience of 1.124 the model says 0.8 % and 6.2 points, as the data do. That person likes 90 cents next year better than a dollar today. And she would give up 6.5 % of her income to be spared a coin toss for 10 %.

So the puzzle is not that no number fits. It is what the numbers say about people.

```python check
assert round(best[i, j], 2) == 0.36
def economy(f, p):
    v = [[p*chance[i][j]*growth[j]**(1 - f) for j in (0, 1)]
         for i in (0, 1)]
    (a, b), (c, d) = v
    det = (1 - a)*(1 - d) - b*c
    w = [((a + b)*(1 - d) + b*(c + d))/det,
         ((c + d)*(1 - a) + c*(a + b))/det]
    s = sum(chance[i][j]*growth[j]*(w[j] + 1)/w[i]
            for i in (0, 1) for j in (0, 1))/2
    r = sum(1/(p*sum(chance[i][j]*growth[j]**-f for j in (0, 1)))
            for i in (0, 1))/2
    ok = (det > 0) & (a < 1) & (d < 1)
    return 100*(r - 1), 100*(s - r), ok
import numpy as np
f = np.linspace(0, 40, 401)[:, None]
r, s, ok = economy(f, np.linspace(0.5, 0.9995, 1000)[None, :])
ok &= (r >= 0) & (r <= 4)
assert round(s[ok & (f <= 30)].max(), 2) == 0.36
far = ok & (f > 5)
assert round(f[far.any(1)].min()) == 31 and round(s[far].min()) == 12
r, s, ok = economy(18.4, 1.124)
assert ok and (round(r, 1), round(s, 1)) == (0.8, 6.2), (r, s)
assert 0.9*1.124 > 1
toss = (0.9**-17.4/2 + 1.1**-17.4/2)**(-1/17.4)
assert round(100*(1 - toss), 1) == 6.5, toss
P, g = np.array(chance), np.array(growth) - 1.018
assert abs(P[0] @ g*g[0]/2 + P[1] @ g*g[1]/2 + 0.14*0.036**2) < 1e-6
assert (6.18 - 0.36)/1.76 > 3
```

=== code | gmm-pricing-quiet | Half a century in which nothing happened
skills: gmm.pricing-kernel, gmm.volatility-bounds
minutes: 12
level: advanced

This market is invented, and its rule is known. Everybody prices with $q = \delta g^{-4}$: the true fear is 4. In 1.7 % of years a disaster takes 40 % of consumption. In all others life is calm. The gap between stocks and bills is 4.4 points a year.

Two thousand economists each see fifty years of it. Each solves one moment condition, $\E[\,g^{-\gamma}(R - R_f)\,] = 0$, for the fear $\gamma$. What will the typical answer be?

```python
import numpy as np
import matplotlib.pyplot as plt

rng = np.random.default_rng(5)
economists, years = 2000, 50
fear, patience = 4.0, 0.97
risk, fall = 0.017, 0.40

happened = rng.random((economists, years)) < risk
g = np.exp(0.02 + 0.02*rng.normal(size=happened.shape))
g = np.where(happened, (1 - fall)*g, g)

def mean_of_power(k):
    # the mean of g**k over everything that can happen
    calm = np.exp(0.02*k + (0.02*k)**2/2)
    return calm*(1 - risk + risk*(1 - fall)**k)

# the true rule sets the prices
bill = 1/(patience*mean_of_power(-fear))
harvest = patience*mean_of_power(1 - fear)
luck = np.exp(0.15*rng.normal(size=g.shape) - 0.15**2/2)
stock = g/harvest*luck
print(f"riskless rate {100*(bill - 1):.1f} %, gap "
      f"{100*(mean_of_power(1)/harvest - bill):.1f} points")

def moment(k):
    return (g**-k[:, None]*(stock - bill)).mean(1)

low, high = np.zeros(economists), np.full(economists, 400.0)
answers = (moment(low) > 0) & (moment(high) < 0)
for _ in range(40):
    middle = (low + high)/2
    above = moment(middle) > 0
    low = np.where(above, middle, low)
    high = np.where(above, high, middle)

quiet = ~happened.any(1)
plt.figure(figsize=(6, 3.7))
bins = np.geomspace(0.5, 400, 60)
print("                 share  median  no answer")
for name, who, colour in [("it happened", ~quiet, "C1"),
                          ("nothing happened", quiet, "C2")]:
    found = low[who & answers]
    print(f"{name:16s}{who.mean():6.0%}{np.median(found):8.0f}"
          f"{1 - answers[who].mean():11.0%}")
    plt.hist(found, bins=bins, color=colour, alpha=0.8, label=name)
plt.xscale("log")
plt.xticks([1, 4, 10, 40, 100, 400], ["1", "4", "10", "40", "100", "400"])
plt.xlabel("estimated fear (the truth is 4)")
plt.ylabel("economists")
plt.legend()
```

One market, two hills. The economists who lived through a disaster say 3. Those who did not say 70, or find no answer at all. No one made a mistake.

A moment condition is an average over everything that *could* happen. A sample mean averages what *did*. When the kernel gets its size from a few terrible years, fifty calm ones miss nearly all of it. The returns of those calm years still carry the premium that the fear created.

So the puzzle may be a fact about people, or about the century that happened to be recorded. Rietz brought rare crashes into this model in 1988 [@rietz1988]. Barro took their chance and size from the disasters of the twentieth century. He reports that they can explain a high premium and a low riskless rate [@barro2006].

=== codechallenge | gmm-pricing-enter | How much fear reaches the cup?
skills: gmm.volatility-bounds
minutes: 13
level: advanced

Stocks and bills once more. Write `needed(a)`, the least spread of a kernel with mean `a` that prices both returns. Then write `kernel(fear)`, which gives the mean and the spread of $\delta g^{-\gamma}$ when log growth is normal. The loop finds the first fear that gets inside.

```python starter
import numpy as np

# gross yearly returns of stocks and bills, 1889 to 1978
mean = np.array([1.0698, 1.0080])
cov = np.array([[0.02736, 0.00139],
                [0.00139, 0.00321]])
# log growth of consumption: mean, variance, and patience
m, v, patience = 0.01752, 0.00123, 0.99

def needed(a):
    return ...

def kernel(fear):
    a = ...       # mean of patience*g**-fear
    spread = ...  # its standard deviation
    return a, spread

fear = 0.0
while fear < 60:
    a, spread = kernel(fear)
    if spread >= needed(a):
        break
    fear += 0.1
```

```python tests
right = np.sqrt((1 - 0.95*mean) @ np.linalg.solve(cov, 1 - 0.95*mean))
assert np.isclose(needed(0.95), right), f"needed(0.95) is {right:.3f}"
a, spread = kernel(10)
right = patience*np.exp(-10*m + 100*v/2)
assert np.isclose(a, right), "a lognormal mean is exp(mean + variance/2)"
right = a*np.sqrt(np.exp(100*v) - 1)
assert np.isclose(spread, right), "spread = mean*sqrt(exp(variance) - 1)"
assert 24 < fear < 26, "the path enters near a fear of 25"
grid = np.linspace(0.9, 1.1, 2001)
low = min(needed(x) for x in grid)
print(f"the lowest point of the cup is {low:.2f}")
print(f"the kernel gets in at a fear of {fear:.0f},")
print(f"with a spread of {kernel(fear)[1]:.2f}")
print(f"and a riskless rate of {100/kernel(fear)[0] - 100:.0f} %")
```

```python solution
import numpy as np

mean = np.array([1.0698, 1.0080])
cov = np.array([[0.02736, 0.00139],
                [0.00139, 0.00321]])
m, v, patience = 0.01752, 0.00123, 0.99

def needed(a):
    miss = 1 - a*mean
    return np.sqrt(miss @ np.linalg.solve(cov, miss))

def kernel(fear):
    a = patience*np.exp(-fear*m + fear**2*v/2)
    return a, a*np.sqrt(np.exp(fear**2*v) - 1)

fear = 0.0
while fear < 60:
    a, spread = kernel(fear)
    if spread >= needed(a):
        break
    fear += 0.1
```

hint: What the mean `a` leaves unpriced is `miss = 1 - a*mean`. The bound is a quadratic form in it.
hint: The log of the kernel has mean `np.log(patience) - fear*m` and variance `fear**2*v`.
hint: For a lognormal variable the spread is the mean times `np.sqrt(np.exp(variance) - 1)`.
success: The cup's lowest point asks for a fear of 10. But at 10 the path is far to the left of it, and it gets inside only at 25.

=== read | gmm-pricing-judge | How to judge a model that is wrong
skills: gmm.pricing-kernel
minutes: 10
level: advanced

Every pricing model is wrong somewhere. So the useful question is not whether it fails a test, but by how much it misses, and where.

Hansen's J seems made for this: take the errors $\E[qR - 1]$ of several assets and ask whether they are zero. But J measures errors in units of their own noise. A kernel that shakes has noisy errors, and noisy errors are easily forgiven.

Here is an invented market of five assets over ninety years, whose true kernel is known. Two wrong kernels compete. The timid one has the right idea and moves too little. The other one is made of dice: it has the right mean and knows nothing.

| Kernel | J rejects at 5 % | Average pricing error | HJ distance |
|---|---|---|---|
| the true one | 5 % | 2.1 points | 0.19 |
| timid | 100 % | 5.1 points | 0.28 |
| dice | 43 % | 12.6 points | 0.46 |

The average error is the root of the mean square over the five assets, and the table shows the middle one of many samples. Even the true kernel misses, because ninety years are only a sample. With endless data the three errors would be 0, 5.0 and 6.8 points.

J throws out the timid kernel every time. It lets the dice pass in more than half of all samples, with errors more than twice as large. Hansen and Jagannathan proposed the measure in the last column, which does not reward a model for shaking [@hansenjagannathan1997].

::: statement The Hansen–Jagannathan distance
Let $e = \E[qR - \mathbf 1]$ be the pricing errors of a kernel $q$ for the gross returns $R$, and let $\E[RR']$ be invertible. Then

$$ {#eq:distance}
d = \sqrt{\,e'\,\E[RR']^{-1}\,e\,}
$$

is the smallest correction that repairs it: $d^2$ is the least value of $\E[(q - q^*)^2]$ among all $q^*$ that price every asset in $R$.
:::

::: proof The nearest kernel that works
Write $q^* = q - w$. It prices the returns when $\E[wR] = e$. Among all such $w$, look for the one with the smallest $\E[w^2]$. Take $w_0 = \lambda'R$ with $\lambda = \E[RR']^{-1}e$. It satisfies the condition. Any other solution differs from it by some $r$ with $\E[rR] = 0$, so $\E[r w_0] = 0$ and $\E[w^2] = \E[w_0^2] + \E[r^2]$. The smallest value is therefore $\E[w_0^2] = \lambda'\E[RR']\lambda = e'\E[RR']^{-1}e$.
:::

In the language of this course, $d$ is GMM with a weight that belongs to the assets and not to the model. The [weight of module 4](/lab/generalized-method-of-moments/#gmm-efficient-01) is the best one for estimating a model you believe. For comparing models that you do not, give all of them the same weight.

## Three ways out of the puzzle

- **Habit.** People fear falling below what they are used to [@campbellcochrane1999]. If only 5 % of their spending lies above the habit, a loss of 1 % takes a fifth of that cushion. A curvature of 2 then acts like a fear of 40.
- **Long-run risk.** A small part of growth is predictable for years ahead, so bad news about it is a great loss today [@bansalyaron2004]. Half a point less growth for twenty years costs nearly a tenth of all consumption after that.
- **Disasters.** The years that set the prices are mostly missing from the record [@barro2006]. In the invented market of this module a fear of 4 earns 4.4 points a year. Without the disasters it would earn 0.2.

Each can match the premium. That is the difficulty: a kernel that nobody can see is a free function, and prices alone cannot choose among them. Another moment can, one that the authors did not aim at: whether premiums rise in recessions, or how far consumption falls in a disaster.

::: pitfall Fitted to what it explains
A model with five free parameters that matches five moments has explained nothing yet. Look for a table with a column of moments that were not used.
:::

::: practice What to report
1. The pricing error of each asset in points a year, before any test statistic.
2. The mean and the spread of the kernel, inside or outside the cup.
3. $d$ for comparing models, J for testing one of them.
4. The moments you did not aim at, and how far off they are.
:::

```python check
import numpy as np
from scipy.stats import chi2
assert round(2/0.05) == 40 and 0.09 < 1 - 0.995**20 < 0.10
def premium(risk):
    calm = lambda k: np.exp(0.02*k + (0.02*k)**2/2)
    power = lambda k: calm(k)*(1 - risk + risk*0.6**k)
    return 100*(power(1)/(0.97*power(-3)) - 1/(0.97*power(-4)))
assert [round(premium(r), 1) for r in (0.017, 0)] == [4.4, 0.2]
b, s, T = np.array([0.4, 0.7, 1.0, 1.3, 1.6]), 0.15, 90
got = {"true": [], "timid": [], "dice": []}
for k in range(1200):
    rng, other = np.random.default_rng(k), np.random.default_rng(10**6 + k)
    f = rng.normal(size=T)
    x = s*f[:, None]*b + 0.10*rng.normal(size=(T, 5))
    R = np.exp(x - (s*b)**2/2 - 0.005)/(0.96*np.exp(-0.4*s*b))
    dice = 0.96*np.exp(1.2*other.normal(size=T) - 0.72)
    kernels = {"true": 0.96*np.exp(-0.4*f - 0.08),
               "timid": 0.96*np.exp(-0.1*f - 0.005), "dice": dice}
    for name, q in kernels.items():
        h = q[:, None]*R - 1
        e = h.mean(0)
        J = T*e @ np.linalg.solve(h.T @ h/T, e)
        d = np.sqrt(e @ np.linalg.solve(R.T @ R/T, e))
        got[name].append([J > chi2.ppf(0.95, 5),
                          100*np.sqrt((e**2).mean()), d])
# without luck: a kernel that shakes by k*f prices exp(-k*s*b) too high
ever = lambda k: 100*np.sqrt(np.mean((np.exp((0.4 - k)*s*b) - 1)**2))
assert [round(ever(k), 1) for k in (0.4, 0.1, 0)] == [0, 5.0, 6.8]
told = {"true": (0.05, 2.15, 0.19), "timid": (1.0, 5.13, 0.28),
        "dice": (0.43, 12.6, 0.46)}
for name, (rejects, points, d) in told.items():
    g = np.array(got[name], float)
    assert abs(g[:, 0].mean() - rejects) < 0.03, (name, g[:, 0].mean())
    assert abs(np.median(g[:, 1])/points - 1) < 0.06, np.median(g[:, 1])
    assert abs(np.median(g[:, 2]) - d) < 0.012, np.median(g[:, 2])
```

=== quiz | gmm-pricing-fund | A fund that returns less than cash
skills: gmm.pricing-kernel
minutes: 4
level: advanced

A fund has returned 1 % a year less than Treasury bills for thirty years. It gained 30 % in each of the three worst recessions. A trustee calls it a waste of money. What does the kernel say?

- [x] Such a fund should earn less than bills: it pays when money is dearest. :: Its covariance with the kernel is positive, so its average return lies below the riskless rate.
- [ ] The trustee is right: a risky asset must pay more than a riskless one. :: Only if its payoffs come at the wrong time. This one pays at the right time.
- [ ] The manager has no skill, but the fund is safe. :: Skill cannot be read from the average alone, and a fund that jumps by 30 % is not safe in the usual sense.
- [ ] Thirty years are too short to say anything about its average. :: The average is uncertain, but the timing of its gains explains its sign without any test.
hint: When does it pay, and what is a dollar worth then?
explain: The premium is minus the covariance with the kernel, over its mean. Fire insurance loses money on average as well.

=== numeric | gmm-pricing-least | How much fear, at least?
skills: gmm.volatility-bounds
minutes: 4
level: advanced

A strategy has earned 5 % a year above bills, with a standard deviation of 20 %. Consumption growth has a standard deviation of 1.5 % a year. Take the relative spread of $\delta g^{-\gamma}$ as γ times the spread of growth. How large must γ be at least?

answer: 16.7
tol: 0.3
hint: The kernel must move by at least the mean excess return over its spread.
explain: The kernel must move by 5/20 = 25 % of its mean. Growth moves by 1.5 %, so γ is at least 0.25/0.015 = 16.7. Calm consumption makes the puzzle harder.

```python check
answer = (5/20)/0.015
```

=== truefalse | gmm-pricing-wild | Must a wild share pay more?
skills: gmm.pricing-kernel
minutes: 3
level: advanced

The price of a small mining share doubles or halves within months. Its swings have nothing to do with anybody's consumption. The pricing kernel says that it must earn a premium for this risk.

answer: false
hint: Which covariance sets the premium?
explain: The premium is set by the covariance with the kernel, and here it is zero. A risk that you can spread over many shares, and that hits you at no special time, costs nothing to bear. If such a share does pay more, look for a cost of trading it, or for luck.

=== case | gmm-pricing-consultant | The model that passed
skills: gmm.pricing-kernel, gmm.volatility-bounds
minutes: 8
level: advanced

A consultant compares two kernels for a pension fund. A follows consumption, and B mixes a dozen market factors. Both were tested on the same 10 portfolios over 90 years. "Model B passes Hansen's test and model A does not," the report says, "so the fund should value its risks with B."

| | A | B |
|---|---|---|
| J statistic, 10 degrees of freedom | 21.2 | 8.4 |
| p-value | 0.02 | 0.59 |
| Average pricing error, points a year | 1.4 | 4.9 |
| Mean of the kernel | 0.98 | 0.90 |
| Spread of the kernel | 0.42 | 2.70 |
| HJ distance | 0.50 | 0.85 |

The average excess return of the portfolios is 7 points a year.

step: Why does B pass?
- [ ] Because it prices the portfolios better than A does. :: Its errors are 4.9 points where A misses by 1.4.
- [ ] Because 90 years are too few for the test. :: They are the same 90 years for both, and A did not pass. The difference lies in the kernels.
- [x] Because its kernel shakes so much. :: J divides by the model's own noise, and a spread of 2.70 makes a great deal of it. Errors of 4.9 points pass for chance.
explain: J answers whether the errors could be chance, given how noisy this kernel is. It does not answer which kernel is closer.

step: Which line do you use to compare the two?
- [x] The pricing errors and the HJ distance. :: Both weigh the errors of A and B in the same way.
- [ ] The p-values, since both models were tested on the same portfolios. :: Each p-value uses its own model's noise, so the two have no common scale.
- [ ] The spread of the kernel, since the cup asks for a large one. :: The cup asks for enough spread. It does not say that the spread prices anything.
explain: To compare models that are both wrong, fix the ruler first. B has the larger errors on both rulers.

step: The mean of kernel B is 0.90. What does that say about its riskless rate?
- [ ] Nothing, because riskless assets were not among the portfolios. :: That is why nobody noticed, but the kernel still implies a rate.
- [x] It is about 11 % a year. :: One over 0.90 is 1.11. B fails on the simplest asset of all.
- [ ] It is 0.90 % a year, close to what bills have paid. :: The mean of the kernel is a price, not a rate.
explain: Always ask a kernel for the price of a riskless dollar. Add bills to the test assets, and B will miss by about nine points.

```python check
import numpy as np
from scipy.stats import chi2
assert round(chi2.sf(21.2, 10), 2) == 0.02
assert round(chi2.sf(8.4, 10), 2) == 0.59
assert round(100/0.90 - 100) == 11 and round(100/0.98 - 100) == 2
# can such a table exist? J, the distance and the size of q are tied
# (B is a sum of many factors, so it is close to normal)
rng, b = np.random.default_rng(3), np.linspace(0.5, 1.5, 10)
f, noise = rng.normal(size=(300, 90)), rng.normal(size=(300, 90, 10))
fair = np.exp(0.42*0.17*b)/0.98 + 0.014*np.where(np.arange(10) % 2, 1, -1)
R = fair*np.exp(0.17*f[:, :, None]*b - (0.17*b)**2/2 + 0.1*noise - 0.005)
A = 0.98*np.exp(-0.41*f - 0.41**2/2)
B = 0.90 + 2.70*rng.normal(size=f.shape)
size = lambda e, M: np.einsum("ri,ri->r", e, np.linalg.solve(
    np.einsum("rti,rtj->rij", M, M)/90, e[:, :, None])[:, :, 0])
for q, J, d, square in ((A, 21.2, 0.50, 0.98**2 + 0.42**2),
                        (B, 8.4, 0.85, 0.90**2 + 2.70**2)):
    h = q[:, :, None]*R - 1
    e = h.mean(1)
    tie = size(e, R)/size(e, h)/(q**2).mean(1)
    low, high = np.percentile(tie, [5, 95])
    assert low < 90*d**2/J/square < high, (low, 90*d**2/J/square, high)
```
