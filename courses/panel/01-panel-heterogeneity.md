---
course: panel
module: panel-heterogeneity
title: 1 · Panel data: the same unit, seen twice
summary: Every panel holds two comparisons, between units and inside them. What each one can tell you, and what a unit carries with it into every year.
---

=== read | panel-heterogeneity-01 | One question, two answers
skills: panel.panel-structure, panel.within-estimator
minutes: 7
level: applied
figure: panel/pooled

If a firm has ten per cent more machines, how much more does it invest?

Eleven American firms were followed from 1935 to 1954, among them General Motors, IBM and a maker of matches. The table is Grunfeld's, one of the most widely used in econometrics [@kleiber2010]. It has 220 rows.

Three regressions on these rows are all correct, and they give three answers.

| What is compared | Ten per cent more plant goes with |
|---|---|
| firms with other firms, on twenty-year averages | 8.7 % more investment |
| each firm with itself, year against year | 3.3 % more |
| all 220 rows at once | 7.0 % more |

These are slopes in logarithms, 0.88, 0.34 and 0.71, turned into per cent. The first two answer different questions. A firm that *has* more plant is a larger firm, with more of everything. A firm that *adds* plant is the same firm, a year later. The word "more" hides a change of subject.

The third number answers neither question. [The next module](/lab/panel-fixed-random-effects/#panel-pooled-bias-01) shows what it is made of.

## Two comparisons in one table

A **panel** follows the same units over several periods: firms, people, countries, schools. Write $x_{it}$ for what unit $i$ shows in period $t$, and split it:

$$
x_{it} = \bar x_i + (x_{it} - \bar x_i).
$$

The first part is the unit's own average. It differs from unit to unit and never moves. The second is the departure from that average. It moves, and it adds up to zero inside every unit. Do the same with $y_{it}$, and you have two tables, one of averages and one of departures.

::: statement Between and within
Let $n$ units be observed in the same $T$ periods, and let $\bar x$ and $\bar y$ be the averages over all rows. Then

$$ {#eq:split}
\begin{aligned}
\sum_{i,t} (x_{it} - \bar x)(y_{it} - \bar y) = {} & T \sum_i (\bar x_i - \bar x)(\bar y_i - \bar y) \\
& + \sum_{i,t} (x_{it} - \bar x_i)(y_{it} - \bar y_i).
\end{aligned}
$$

The first part is called **between**, the second **within**. Each has a slope of its own:

$$
\begin{aligned}
b_B &= \frac{\sum_i (\bar x_i - \bar x)(\bar y_i - \bar y)}{\sum_i (\bar x_i - \bar x)^2}, \\
b_W &= \frac{\sum_{i,t} (x_{it} - \bar x_i)(y_{it} - \bar y_i)}{\sum_{i,t} (x_{it} - \bar x_i)^2}.
\end{aligned}
$$

Neither slope limits the other. For any two numbers there is a panel that has them as its between and its within slope.
:::

::: proof The mixed products vanish
Write $x_{it} - \bar x = (\bar x_i - \bar x) + (x_{it} - \bar x_i)$, do the same for $y$, and multiply. Of the four products two are mixed. In a mixed one the average part is the same number in every period of a unit, so it can stand before the sum over $t$. What is left is a sum of departures from an average, and that is zero. The two unmixed products are [eq:split].

For the last sentence, take any averages $\bar x_i$ that differ and any departures $w_{it}$ that sum to zero in each unit. Set $x_{it} = \bar x_i + w_{it}$ and $y_{it} = b\,\bar x_i + c\,w_{it}$. The averages of $y$ are $b\,\bar x_i$, so its between slope is $b$. Its departures are $c\,w_{it}$, so its within slope is $c$.
:::

The two can even disagree in sign. The picture beside this lesson holds eight simulated firms. Between them, more advertising goes with fewer sales, because the firms that sell little advertise most. Inside each of them, more advertising brings more sales.

::: example Income and democracy
Rich countries are more democratic than poor ones. Do countries become more democratic as they grow rich? Acemoglu, Johnson, Robinson and Yared compared each country with itself. The strong association between countries was gone [@acemoglu2008]. Both facts are true, and only one of them speaks about a country that grows.
:::

::: practice Before the first regression
- Say which comparison your question needs: units that have more, or units that get more.
- Print how much of the variation of $x$ lies between units and how much within. If almost nothing moves within, the data cannot answer the second question.
- Put the comparison into the sentence. Write "a firm that adds ten per cent to its plant invests 3.3 % more", never "ten per cent more plant means 7 % more investment".
:::

```python check
import numpy as np
import statsmodels.api as sm
g = sm.datasets.grunfeld.load_pandas().data
x, y, firm = np.log(g["capital"]), np.log(g["invest"]), g["firm"]
xa, ya = (v.groupby(firm).transform("mean") for v in (x, y))
slope = lambda a, b: (a*b).sum()/(a*a).sum()
b = [slope(xa - x.mean(), ya - y.mean()), slope(x - xa, y - ya),
     slope(x - x.mean(), y - y.mean())]
assert len(g) == 220 and firm.nunique() == 11
assert [round(v, 2) for v in b] == [0.88, 0.34, 0.71]
assert [round(100*(1.1**v - 1), 1) for v in b] == [8.7, 3.3, 7.0]
```

=== read | panel-heterogeneity-02 | Seen once, a firm can explain anything
skills: panel.panel-structure, panel.pooled-bias
minutes: 8
level: applied
figure: panel/levels

Take one year of the table and two of its firms. In 1954 General Electric had plant worth 889 million dollars and invested 190. IBM had 239 and invested 136. What does a million of plant bring?

| Story | A million more plant adds | General Electric's own level | IBM's own level |
|---|---|---|---|
| Plant does nothing | 0 | 190 | 136 |
| Plant explains the whole gap | 0.083 | 116 | 116 |
| Plant does a great deal | 0.50 | −255 | 16 |

All three stories fit both rows without any error. The year 1954 cannot choose between them, and neither can a table of ten thousand firms seen once.

Now look at the same firms in 1950 as well. General Electric added 242 million to its plant and raised its investment by 96. IBM added 74 and raised it by 58. Whatever was special about either firm stood on both sides of the subtraction, and it is gone. The ratios are 0.40 and 0.79. They disagree, but they are answers.

## A name for what never moves

$$ {#eq:model}
y_{it} = \alpha_i + \beta x_{it} + \varepsilon_{it}
$$

The **unit effect** $\alpha_i$ is everything about unit $i$ that matters for $y$ and stands still during the study. For a firm it is the product, the site, the founder's habits, the way the books are kept. Nobody has a column for it. Its other name is unobserved heterogeneity.

::: statement Once is never, twice is enough
In [eq:model] let $\alpha_i$ be any number, related to $x$ in any way.

(a) If every unit is seen once, every slope fits. For each number $b$ the levels $\alpha_i = y_{i1} - b\,x_{i1}$ make the model hold without error.

(b) Let every unit be seen twice, and write $\Delta x_i = x_{i2} - x_{i1}$. Suppose that $\E[\varepsilon_{it} \mid x_{i1}, x_{i2}, \alpha_i] = 0$ for both periods and that $\E[(\Delta x_i)^2] > 0$. Then

$$
\beta = \frac{\E[\Delta x_i\, \Delta y_i]}{\E[(\Delta x_i)^2]}.
$$
:::

::: proof One subtraction
(a) Put the levels into the model and every error is zero.

(b) Subtract the first period from the second: $\Delta y_i = \beta\, \Delta x_i + \Delta\varepsilon_i$. The level is gone. Multiply by $\Delta x_i$ and take expectations. [Given both values](/lab/statistical-foundations-simulation-asymptotics/#foundations-probability-guide) of $x$, the change $\Delta x_i$ is a known number and $\Delta\varepsilon_i$ has mean zero. So $\E[\Delta x_i\,\Delta\varepsilon_i] = 0$, and $\beta$ is the ratio of what remains.
:::

This is what a panel buys. It is a control for everything that never moves, measured or not, imagined or not.

## The price is in the condition

The condition in (b) is called **strict exogeneity**. The error of each period must have nothing to do with $x$ in *any* period, past or future. That says two things. Nothing that moves may push both $x$ and $y$. And a surprise in $y$ today must not change $x$ tomorrow.

::: pitfall Today's investment is tomorrow's plant
Grunfeld's table breaks the second rule. Inside a firm, each extra million of investment adds 0.47 million to next year's plant. So a lucky year raises the later values of $x$, and with them the firm's average. Subtract that average, and in the lucky year itself $x$ looks low while $y$ is high. That pulls the within slope down.

The damage shrinks as the years grow. [Module 6](/lab/panel-fixed-random-effects/#panel-dynamic-idea) puts a number on it.
:::

::: practice Two lists, before any code
- **What never moves here?** It is in $\alpha_i$, and the second look takes care of it.
- **What moves, and could push both $x$ and $y$?** A new manager, a strike, a rival next door. Subtraction does nothing about these.
- Then ask of every regressor whether this year's outcome changes its value next year.
:::

```python check
import numpy as np
import statsmodels.api as sm
g = sm.datasets.grunfeld.load_pandas().data
def row(firm, year):
    r = g[(g["firm"] == firm) & (g["year"] == year)].iloc[0]
    return r["capital"], r["invest"]
(k1, i1), (k2, i2) = row("General Electric", 1954), row("IBM", 1954)
assert (round(k1), round(i1), round(k2), round(i2)) == (889, 190, 239, 136)
s = (i1 - i2)/(k1 - k2)
assert round(s, 3) == 0.083 and round(i1 - s*k1) == round(i2 - s*k2) == 116
assert (round(i1 - 0.5*k1), round(i2 - 0.5*k2)) == (-255, 16)
(a1, b1), (a2, b2) = row("General Electric", 1950), row("IBM", 1950)
assert (round(k1 - a1), round(i1 - b1)) == (242, 96)
assert (round(k2 - a2), round(i2 - b2)) == (74, 58)
assert (round((i1 - b1)/(k1 - a1), 2), round((i2 - b2)/(k2 - a2), 2)) == (0.40, 0.79)
g = g.sort_values(["firm", "year"])
g["next"] = g.groupby("firm")["capital"].shift(-1) - g["capital"]
h = g.dropna()
d = h[["invest", "next"]] - h.groupby("firm")[["invest", "next"]].transform("mean")
assert round((d["invest"]*d["next"]).sum()/(d["invest"]**2).sum(), 2) == 0.47
```

=== code | panel-heterogeneity-03 | Eleven clouds and three slopes
skills: panel.panel-structure
minutes: 9
level: applied

Look at a panel as a panel before you fit anything. Is every unit there in every year? Count, and then see how much of the movement lies between the units. The picture draws the cloud of each firm, with one common slope through its own centre, and the pooled line across them all.

Before you run it, say which of the two kinds of line will be steeper.

```python
import numpy as np
import matplotlib.pyplot as plt
import statsmodels.api as sm

# Eleven American firms, 1935 to 1954, in millions of 1947 dollars
g = sm.datasets.grunfeld.load_pandas().data
firm, seen = g["firm"], g.groupby("firm")["year"].count()
print(f"{len(seen)} firms, {seen.min()} to {seen.max()} years each")

x, y = np.log(g["capital"]), np.log(g["invest"])
# split every number: the firm's average, and the departure from it
xa = x.groupby(firm).transform("mean")
ya = y.groupby(firm).transform("mean")

def slope(a, b):
    return (a*b).sum()/(a*a).sum()

between = slope(xa - x.mean(), ya - y.mean())
within = slope(x - xa, y - ya)
pooled = slope(x - x.mean(), y - y.mean())
share = ((xa - x.mean())**2).sum()/((x - x.mean())**2).sum()
print(f"between firms {between:.2f}, inside firms {within:.2f}")
print(f"all rows at once {pooled:.2f}")
print(f"{share:.0%} of the variation of plant is between firms")

plt.figure(figsize=(6, 3.7))
plt.scatter(x, y, s=7, color="C0", alpha=0.5)
for name in seen.index:
    own = firm == name
    ends = np.array([x[own].min(), x[own].max()])
    plt.plot(ends, ya[own].iloc[0] + within*(ends - xa[own].iloc[0]),
             color="C1")
ends = np.array([x.min(), x.max()])
plt.plot([], [], color="C1", label="inside each firm")
plt.plot(ends, y.mean() + pooled*(ends - x.mean()), color="C2",
         label="all rows at once")
plt.legend()
plt.xlabel("plant and equipment, logarithm")
plt.ylabel("investment, logarithm")
```

The pooled line is about twice as steep as the lines inside the firms. It climbs from the match maker to General Motors, and that is mostly a climb from small to large.

Two hundred and twenty rows, but the between slope rests on eleven points. So ask who holds it up. Leave out any single firm, and it stays between 0.77 and 0.97, while the within slope stays between 0.31 and 0.39. The gap is real.

It is not always so. Replace investment by the firm's market value, and logarithms by dollars. The between slope is then 4.5. Without General Motors it is 1.6, and without the three largest firms −0.2. That slope was three firms with a line through them.

```python check
assert (round(between, 2), round(within, 2), round(pooled, 2)) == (0.88, 0.34, 0.71)
assert round(share, 2) == 0.69
def two(keep, u, v):
    a, b, f = u[keep], v[keep], firm[keep]
    m, k = a.groupby(f).transform("mean"), b.groupby(f).transform("mean")
    return slope(m - a.mean(), k - b.mean()), slope(a - m, b - k)
out = np.array([two(firm != name, x, y) for name in seen.index])
assert (out[:, 0].min().round(2), out[:, 0].max().round(2)) == (0.77, 0.97)
assert (out[:, 1].min().round(2), out[:, 1].max().round(2)) == (0.31, 0.39)
k, v = g["capital"], g["value"]
big = ["General Motors", "US Steel", "General Electric"]
told = [two(firm == firm, k, v)[0], two(firm != big[0], k, v)[0],
        two(~firm.isin(big), k, v)[0]]
assert [round(t, 1) for t in told] == [4.5, 1.6, -0.2]
```

=== quiz | panel-heterogeneity-04 | What stands still for two years?
skills: panel.panel-structure
minutes: 3
level: applied

You follow 60 restaurants month by month for two years and give each one its own level $\alpha_i$. Which of these is part of that level?

- [x] The street the restaurant stands on. :: It matters for the number of guests and it does not change during the study.
- [ ] A cook who left after the first summer. :: A cook matters, but this one only for some of the months. What changes inside a restaurant is in the error.
- [ ] The rain of each month. :: It moves every month. If it is the same for all sixty, it is a time effect, not a unit effect.
- [ ] The price of lunch, which you record every month. :: You observe it and it moves, so it can stand on the right as a regressor.
hint: The level carries an $i$ and no $t$.
explain: A unit effect holds what is constant during *these* two years. In a study of thirty years the street would change its character as well, and would no longer be part of it.

=== quiz | panel-heterogeneity-05 | A large secret, and an innocent one
skills: panel.pooled-bias
minutes: 4
level: applied

The sixty restaurants differ enormously in quality, which you cannot see. Each month a lottery decides which of them may offer a discount voucher. You regress guests on the voucher with all 1,440 rows and leave quality out. What does the missing quality do to the slope?

- [ ] It biases it, because quality matters a great deal and is missing. :: To bias the slope it must also be related to the voucher, and a lottery does not look at quality.
- [ ] Nothing at all, since the lottery takes care of it. :: The centre is safe, but quality stays in the error and widens the interval.
- [x] It leaves the slope right on average and makes it less certain. :: Quality is unrelated to the voucher, so it only adds noise, and a lot of it.
- [ ] It pushes it up, because good restaurants have more guests. :: They do, but they did not get the voucher more often.
hint: Two things can go wrong with an estimate: its centre and its spread.
explain: The size of the unit effects decides the noise. Their relation to $x$ decides the bias. Here there is much of the first and none of the second.

=== fillblank | panel-heterogeneity-06 | Twenty years in one number
skills: panel.panel-structure
minutes: 3
level: applied

You replace each firm by its twenty-year average and regress average investment on average plant. This regression uses only the variation ___ firms.

lead: Eleven firms, twenty years, and after averaging eleven rows.
accept: between | across | among | in between
hint: An average has no years left in it.
explain: All that moved inside a firm was averaged away. What is left compares firms with firms. The regression on departures from the averages is its mirror image: it uses only the variation within them.
