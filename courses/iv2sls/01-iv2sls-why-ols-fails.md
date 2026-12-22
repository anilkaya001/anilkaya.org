---
course: iv2sls
module: iv2sls-why-ols-fails
title: 1 · Why OLS fails
summary: A regression follows whatever moved x. When the error moved it too, the slope belongs to nobody.
---

=== read | iv2sls-why-ols-fails-01 | Copper got dearer, and the world bought more
skills: iv2sls.endogeneity
minutes: 9
level: applied

Between 1951 and 1975 the world used most copper in the years when copper was dear. Regress the logarithm of world consumption on the logarithm of the price, and the slope is +1.15 with a standard error of 0.27. A price 10 % higher went with about 12 % more copper.

Nobody lays more cable because the metal got expensive. So what is this number the slope of?

## A trail of crossings

Draw one point for each year, its price and its consumption. In that year the price settled where buyers and sellers agreed, where a demand curve crossed a supply curve. A year later both curves had moved, and the crossing with them. The points are a trail of crossings. No buyer and no seller ever walked along it.

Two extreme worlds make this plain. If only demand moves, every crossing lies on the supply curve, and a line through the points *is* the supply curve. If only supply moves, the crossings draw demand. When both move, each for reasons of its own, the line lies between the two and is nobody's curve.

::: statement What a line through a market finds
Let demand be $q = \beta p + \varepsilon$ and supply be $q = \gamma p + w$, with quantity $q$ and price $p$. Demand falls and supply rises, so $\beta < \gamma$. The shifts $\varepsilon$ of demand and $w$ of supply are unrelated, with variances $\sigma_\varepsilon^2$ and $\sigma_w^2$. In a large sample the OLS slope of $q$ on $p$ tends to

$$ {#eq:market}
\frac{\gamma\,\sigma_\varepsilon^2 \;+\; \beta\,\sigma_w^2}{\sigma_\varepsilon^2 + \sigma_w^2},
$$

an average of the two slopes. The slope of supply is weighted by how much *demand* moved, and the slope of demand by how much *supply* moved.
:::

So the regression shows you the curve that stood still. Working said it in 1927: whether a fitted line comes close to demand or to supply depends on which of the two varied more [@working1927].

::: proof Two crossings and a ratio
At the crossing $\beta p + \varepsilon = \gamma p + w$, so

$$
p = \frac{\varepsilon - w}{\gamma - \beta}, \qquad q = \beta p + \varepsilon = \frac{\gamma\varepsilon - \beta w}{\gamma - \beta}.
$$

The shifts are unrelated, so products of $\varepsilon$ and $w$ average to zero. That leaves

$$
\Cov(q, p) = \frac{\gamma\sigma_\varepsilon^2 + \beta\sigma_w^2}{(\gamma - \beta)^2}, \qquad \Var(p) = \frac{\sigma_\varepsilon^2 + \sigma_w^2}{(\gamma - \beta)^2}.
$$

OLS tends to the first divided by the second.
:::

The trouble sits in the price itself. A year of strong demand is a year of high prices, so the price contains $\varepsilon$. The regressor and the error of the demand equation move together. A regressor is **exogenous** when it does not: $\Cov(x, \varepsilon) = 0$. It is **endogenous** when it does. Price in a market is endogenous by construction.

::: example Holding things fixed
| Held fixed | Slope of log consumption on log price |
|---|---|
| Nothing | +1.15 (0.27) |
| Income per head | −0.05 (0.14) |
| Income per head, price of aluminium | −0.18 (0.11) |

The world grew richer in these years, and that kept pushing demand outwards, along supply. Hold income fixed and much of that push is gone. The slope drops from +1.15 to about zero. But whatever still moves demand still moves the price. The last number is a mixture too, with less supply in it.
:::

::: aside What the wrong slope still knows
An average lies between the things it averages. So if the two shifts are unrelated, the slope of demand lies below the OLS slope, and the slope of supply above it. That is a bound, and no instrument was needed for it. It is only as good as the claim about the shifts, and for copper that claim fails: a growing world moved buyers and mines alike. MacKay and Miller show how far such claims can go. They can bound the effect of a price, or even pin it down [@mackay2025].
:::

::: pitfall A close fit proves nothing here
The last regression explains 96 % of the variation in consumption. That says how well a line follows the points. The points are crossings, and a line can follow them closely without being anyone's demand.
:::

::: practice Before the regression
1. Write the equation you want, and next to it a list of what sits in its error.
2. Ask who set $x$, and what they knew when they set it. If the list and the answer share a word, OLS answers another question.
3. Say "goes with" until you have done both. "Raises" is for later.
:::

::: aside The first instrument
The cure is almost as old as the diagnosis. In 1928 Philip Wright published a book on the tariff on animal and vegetable oils. Its Appendix B uses something that moves one curve and leaves the other alone, such as the weather. There the estimator of this course first appeared.

The appendix does not read like the rest of the book. So some said that his son Sewall, a famous geneticist, had written it. Stock and Trebbi compared the habits of both pens [@stock2003], and the style points to the father. In 2025 the Econometrics Journal printed the appendix again, graphs and all, because so much of today's method is already in it [@abbring2025].
:::

```python check
import numpy as np, statsmodels.api as sm
assert 11 < (1.1**1.149 - 1)*100 < 12.5
rng = np.random.default_rng(1)
b, g, se, sw = -0.5, 0.7, 1.5, 0.5
e, w = se*rng.normal(size=400_000), sw*rng.normal(size=400_000)
p = (e - w)/(g - b)
q = b*p + e
slope = np.cov(q, p)[0, 1]/p.var()
assert abs(slope - (g*se**2 + b*sw**2)/(se**2 + sw**2)) < 0.01
```

=== read | iv2sls-why-ols-fails-02 | One formula, three ways to be wrong
skills: iv2sls.endogeneity
minutes: 9
level: applied
figure: iv2sls/hidden

In a simulated town a year of school adds exactly 0.30 to monthly pay, in thousands. A statistician who does not know this asks 50 people about their schooling and their pay. OLS tells her 0.72. She is careful, so she asks more people.

| People asked | OLS, on average | Standard error | The 95 % interval holds the truth in |
|---|---|---|---|
| 20 | 0.71 | 0.16 | 30 % of samples |
| 50 | 0.72 | 0.10 | 2 % |
| 100 | 0.72 | 0.07 | none |
| 5,000 | 0.73 | 0.01 | none |

More data made her more certain. It did not make her less wrong. The interval shrank around the wrong place.

What she could not see is ability. In this town, people who are quick stay longer in school. They would also earn more with the same schooling.

::: statement The bias of OLS
Let $y = \beta x + \varepsilon$, with the means taken out. As the sample grows, the OLS slope tends to

$$ {#eq:bias}
\beta + \frac{\Cov(x, \varepsilon)}{\Var(x)}.
$$

It tends to $\beta$ if and only if $x$ is exogenous, $\Cov(x, \varepsilon) = 0$.
:::

::: proof One line
The slope tends to $\Cov(x, y)/\Var(x)$. Put in $y = \beta x + \varepsilon$. The covariance becomes $\beta\Var(x) + \Cov(x, \varepsilon)$. Divide.

With controls in the regression the same holds for the part of $x$ that they do not explain. That is the [Frisch–Waugh–Lovell](/lab/ordinary-least-squares/#ols-controls-leftover) theorem.
:::

The sample size appears nowhere in the formula. All that matters is how $x$ came to be tangled with the error. There are three ways, and each has its own rule for the sign.

**A hidden cause.** The error contains something that also moves $x$. The sign of the bias is the product of two signs: what it does to $x$, times what it does to $y$. In the town, pay is $0.30\,x + 1.2\,a + e$ with ability $a$, and ability moves schooling one for one. The covariance is 1.2 and the variance of schooling is 2.81. The bias is 1.2/2.81 = 0.43, and 0.30 + 0.43 = 0.73.

**An answer.** Here $y$ moves $x$ in return. Cities hire police because crime is high. Prices rise because buyers are keen. The bias takes the sign of that answer.

**Noise in $x$.** You observe $x = x^* + m$, the truth plus an error of measurement that has nothing to do with the rest. Then $y = \beta x^* + e = \beta x + (e - \beta m)$, so the new error contains $-\beta m$. If $x^*$ itself is exogenous, OLS tends to

$$ {#eq:noise}
\beta\cdot\frac{\Var(x^*)}{\Var(x^*) + \Var(m)}.
$$

It is pulled towards zero, whatever the sign of $\beta$. If noise is the only trouble, turn the regression round. One over the slope of $x$ on $y$ tends to $\beta + \Var(e)/(\beta\Var(x^*))$, too far from zero. The truth lies between the two.

::: example Two errors that cancel
Now let the people of the town misremember their schooling, with a random error of two years. Its variance is 4. The covariance of pay with *reported* schooling is still 0.30 · 2.81 + 1.2 = 2.043. The variance of reported schooling is 2.81 + 4 = 6.81.

OLS tends to 2.043/6.81 = 0.30. It is exactly right, and for no good reason. Remember this town when a result looks plausible.
:::

::: pitfall The sign is not a habit
"Ability makes OLS too high" is what everybody says about schooling. Griliches showed in 1977 that the bias need not be upward, and that errors in schooling may even reverse it [@griliches1977]. Ashenfelter and Krueger compared identical twins with different schooling. Ability did not bias the return upwards in their data, and errors of measurement biased it downwards [@ashenfelter1992]. The sign is an argument about each of the three ways, not a reflex.
:::

::: aside The sample can do it too
Suppose school and ability had nothing to do with each other, but only people with good pay answered the survey. Those among them with little school must have much ability, or their pay would not be good. The choice of the sample has tied the two together. So ask who is missing from the table before you ask what is missing from the equation.
:::

::: practice Write the sign down first
- For each of the three ways, write whether it applies and which way it pulls.
- Ask what a [control](/lab/ordinary-least-squares/#ols-controls-bad) could remove. It can remove a cause that you measured. It cannot undo an answer, and it makes noise in $x$ worse.
- Then look at the estimate.
:::

Nothing in the data shows you $\varepsilon$, so no further rows will reveal the covariance. What is missing is another kind of knowledge: something that moves $x$, and about which you know where it came from. That is an instrument, and it opens [the next module](/lab/instrumental-variables-2sls/#iv2sls-instruments-01).

```python check
import numpy as np
assert np.isclose(1.2/2.81, 0.43, atol=.005) and np.isclose(0.3*2.81 + 1.2, 2.043)
assert np.isclose(2.043/6.81, 0.30)
rng = np.random.default_rng(2)
def town(n, reps):
    a = rng.normal(size=(reps, n))
    won = np.arange(n) % 2
    x = 12 + 2*won + a + 0.9*rng.normal(size=(reps, n))
    return x, 0.30*x + 1.2*a + 0.6*rng.normal(size=(reps, n))
want = {20: (.71, .16, .30), 50: (.72, .10, .02), 100: (.72, .07, 0), 5000: (.73, .01, 0)}
for n, (b0, s0, c0) in want.items():
    x, y = town(n, 6000 if n < 1000 else 60)
    x, y = x - x.mean(1, keepdims=True), y - y.mean(1, keepdims=True)
    xx = (x**2).sum(1)
    b = (x*y).sum(1)/xx
    s = np.sqrt(((y - b[:, None]*x)**2).sum(1)/(n - 2)/xx)
    t = {20: 2.101, 50: 2.011, 100: 1.984, 5000: 1.96}[n]
    assert abs(b.mean() - b0) < .0075, (n, b.mean())
    assert abs(s.mean() - s0) < .006, (n, s.mean())
    assert abs((abs(b - .30) < t*s).mean() - c0) < .02, n
x, y = town(200_000, 1)
seen = x[0] + 2*rng.normal(size=200_000)
assert abs(np.cov(seen, y[0])[0, 1]/seen.var() - 0.30) < .006
# noise alone: the regression and its reverse stand on two sides
real = 2*rng.normal(size=200_000)
pay = -0.5*real + rng.normal(size=200_000)
told = real + 2*rng.normal(size=200_000)
both = np.cov(told, pay)
assert abs(both[0, 1]/both[0, 0] + 0.25) < .01
assert abs(both[1, 1]/both[0, 1] - (-0.5 - 1/(0.5*4))) < .02
```

=== code | iv2sls-why-ols-fails-03 | Ask the copper market itself
skills: iv2sls.endogeneity
minutes: 9
level: applied

Twenty-five years of the world copper market, one row a year. The real price, world consumption, an index of income and the price of aluminium, which can replace copper in a cable.

Three of the four slopes you have seen. The fourth is new: it compares changes from one year to the next, so that whatever grows steadily drops out. Will demand slope down at last?

```python
import numpy as np
import matplotlib.pyplot as plt
import statsmodels.api as sm

d = sm.datasets.copper.load_pandas().data
q, p, income, aluminium = [np.log(d[c].to_numpy()) for c in (
    "WORLDCONSUMPTION", "COPPERPRICE", "INCOMEINDEX", "ALUMPRICE")]

def slope(y, *columns):
    X = sm.add_constant(np.column_stack(columns))
    fit = sm.OLS(y, X).fit()
    return fit.params[1], fit.bse[1], fit.rsquared

print("elasticity of consumption to price   (se)    R2")
for name, y, columns in [
        ("nothing held fixed", q, [p]),
        ("income", q, [p, income]),
        ("income and aluminium", q, [p, income, aluminium]),
        ("changes, year to year", np.diff(q), [np.diff(p)])]:
    b, se, r2 = slope(y, *columns)
    print(f"{name:25s} {b:9.2f}  ({se:.2f})  {r2:.2f}")

b = np.polyfit(p, q, 1)
plt.figure(figsize=(6, 3.7))
plt.plot(p, q, color="C3", lw=.8)
plt.plot(p, q, "o", color="C0", ms=5)
ends = np.array([p.min(), p.max()])
plt.plot(ends, b[0]*ends + b[1], color="C1")
for i, year in [(0, "1951"), (-1, "1975")]:
    plt.text(p[i] + .01, q[i] - .05, year, color="C0")
plt.xlabel("log of the real price of copper")
plt.ylabel("log of world consumption")
```

Follow the thin line from 1951. The market wanders up and to the right as the world grows, and OLS draws the direction of the wandering.

In changes the common growth is gone, and the slope falls to 0.15. It is still not negative. Taking out a trend does not take out demand: a good year still raises price and consumption together.

```python check
b, se, r2 = slope(q, p)
assert abs(b - 1.15) < .005 and abs(se - .27) < .005
b, se, r2 = slope(q, p, income)
assert abs(b + .05) < .005 and abs(se - .14) < .006
b, se, r2 = slope(q, p, income, aluminium)
assert abs(b + .18) < .005 and abs(se - .11) < .005 and abs(r2 - .96) < .005
dq, dp = np.diff(q), np.diff(p)
assert abs(np.polyfit(dp, dq, 1)[0] - .15) < .005
```

=== interactive | iv2sls-why-ols-fails-04 | Which curve do you see?
skills: iv2sls.endogeneity
minutes: 7
level: applied
param: demand | How much demand moves | 0 to 2 by 0.1 | 1.5
param: supply | How much supply moves | 0 to 2 by 0.1 | 0.5

Demand falls with the price, with slope −0.5. Supply rises, with slope 0.7. Each point is the crossing of one year, and you run OLS through forty of them.

Bring the movement of demand down to 0 and watch where the line goes. Then make the two movements equal. Whose slope is that?

```python
import numpy as np
import matplotlib.pyplot as plt

demand, supply = {{demand}}, {{supply}}
beta, gamma, years = -0.5, 0.7, 40
rng = np.random.default_rng(5)

e = demand*rng.normal(size=years)
w = supply*rng.normal(size=years)
p = (e - w)/(gamma - beta)          # where the curves cross
q = beta*p + e

wide = np.array([-4.5, 4.5])
plt.figure(figsize=(6, 3.7))
plt.plot(wide, beta*wide, color="C3", ls=":")
plt.plot(wide, gamma*wide, color="C3", ls=":")
plt.text(-4.3, 2.35, "demand", color="C3")
plt.text(3.2, 2.85, "supply", color="C3", ha="right")
plt.plot(p, q, "o", color="C0", ms=5)
plt.xlim(-4.6, 4.6)
plt.ylim(-3.6, 3.6)
plt.xlabel("price, away from its mean")
plt.ylabel("quantity, away from its mean")

if demand == 0 and supply == 0:
    print("Nothing moves: one crossing, seen forty times.")
else:
    b = np.polyfit(p, q, 1)[0]
    limit = gamma*demand**2 + beta*supply**2
    limit /= demand**2 + supply**2
    plt.plot(wide, b*wide, color="C1")
    print(f"demand has slope {beta}, supply has slope {gamma}")
    print(f"OLS finds {b:z.2f}; with many years it tends to {limit:z.2f}")
```

With equal movements the line is nearly flat, and nobody in this market behaves like that. When only supply moves, the points lie on demand and OLS is right. That is the whole idea of what follows. If you could find movements that come from supply alone, and use only those, a regression would draw demand.

```python check
# equal movements: nearly flat, in these forty years and in the limit
e, w = np.random.default_rng(5).normal(size=(2, years))
p = (e - w)/(gamma - beta)
assert abs(np.polyfit(p, beta*p + e, 1)[0]) < 0.12
assert np.isclose((gamma + beta)/2, 0.10)
# only supply moves: the points lie on demand
p = -w/(gamma - beta)
assert np.isclose(np.polyfit(p, beta*p, 1)[0], beta)
```

=== quiz | iv2sls-why-ols-fails-05 | Ten times the data
skills: iv2sls.endogeneity
minutes: 3
level: applied

A study of 2,000 adults finds that a year of school goes with 10 % higher pay. Ability is not in the data. A census offers 20,000 adults and the same columns. What will change?

- [ ] The estimate will move closer to the true effect, as averages do. :: It will move closer to its own limit, which is the effect plus the bias.
- [ ] The bias will be about a third as large. :: Only the noise shrinks with the sample. The covariance with ability stays.
- [ ] The interval will be more likely to hold the true effect. :: Less likely: it is narrower around the same wrong centre.
- [x] The standard error will be about a third as large. :: The square root of 10 is 3.2. The centre stays where it was, at the effect plus the bias.
hint: Look for the sample size in the formula of the bias.
explain: A larger sample sharpens whatever the method aims at. Here it aims at the effect plus the bias.

=== quiz | iv2sls-why-ols-fails-06 | More police, more crime
skills: iv2sls.endogeneity
minutes: 4
level: applied

Across 300 cities, crime is higher where there are more police officers per head. City halls hire officers when crime goes up. What does the positive slope tell you about the effect of police on crime?

- [ ] The effect is positive, only smaller than the slope. :: Taking away a positive bias may well leave a negative number.
- [x] The effect lies below the slope, because crime brings in officers. :: Hiring in answer to crime adds a positive covariance, so OLS is too high. The effect may even be negative.
- [ ] The effect lies above the slope, and shows after some delay. :: Officers may need time to work. Delay does not turn the sign of the city halls' answer.
- [ ] The effect is zero, because the slope is only the city halls' answer. :: The slope mixes the answer with the effect. It cannot show that one of them is zero.
hint: Which way does crime move the number of officers?
explain: The bias has the sign of the answer: more crime, more officers. So the true effect is lower than the slope, by an unknown amount.
