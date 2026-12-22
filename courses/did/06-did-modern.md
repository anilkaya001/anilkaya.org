---
course: did
module: did-modern
title: 6 · Comparing like with like
summary: Estimate one wave and one year at a time against units that are still untreated, then choose the average yourself. And what changes when the treatment comes in doses.
---

=== read | did-modern-clean | One wave, one year, one clean comparison
skills: did.group-time-effects
minutes: 9
level: advanced
figure: did/cells

The regression of the last module chose its comparisons by itself. Choose them yourself.

Here are the forty states again, with one change. The states of 2011 copied a weaker law: Sunday mornings only. In the first wave a shop gains 0.3 people more each year, in the second 0.1. Over all states and years under the law the average gain is 1.90. The two-way regression, fed with data that have no noise at all, reports 0.07.

Now ask something smaller. What had the law done by 2008 in the states of 2004? Take those fifteen states' change from 2003, the last year before the law, to 2008. Subtract the same change in the twenty-five states that had no law in either year. The answer is +1.5, and it is exactly right. Do the same for every wave and every year. That is 17 + 10 = 27 small experiments, and each one is the two-by-two of [module 1](/lab/difference-in-differences/#did-idea-02).

::: statement Group-time effects
Let $G_i$ be the period in which unit $i$ adopts, with $G_i = \infty$ if it never does. Let $y_{it}(g)$ be its outcome if it adopts in period $g$, and $y_{it}(0)$ if it never adopts. For a wave $g$ and a period $t \ge g$ the **group-time effect** is

$$
\text{ATT}(g,t) = \E[\,y_{it}(g) - y_{it}(0) \mid G_i = g\,].
$$

Suppose nobody anticipates the treatment or feels that of others. Suppose too that from $g - 1$ to $t$, untreated, wave $g$ would have moved in parallel with the units not yet treated by $t$. Then

$$ {#eq:gt}
\begin{aligned}
\text{ATT}(g,t) ={}& \E[\,y_{it} - y_{i,g-1} \mid G_i = g\,]\\
&- \E[\,y_{it} - y_{i,g-1} \mid G_i > t\,].
\end{aligned}
$$
:::

::: proof The same four lines, for each cell
In period $g - 1$ nobody in wave $g$ feels the treatment, so $y_{i,g-1} = y_{i,g-1}(0)$. In period $t$ the wave shows $y_{it}(g)$. Add and subtract $y_{it}(0)$:

$$
\begin{aligned}
\E[y_{it} - y_{i,g-1} \mid G_i = g] ={}& \text{ATT}(g,t)\\
&+ \E[y_{it}(0) - y_{i,g-1}(0) \mid G_i = g].
\end{aligned}
$$

Units with $G_i > t$ are untreated in both periods, so their change is a change of $y_{it}(0)$. By parallel trends it equals the last term. Subtract it and ATT$(g,t)$ remains.
:::

Callaway and Sant'Anna built their method on these cells [@callaway2021]. One choice stays with you. Controls may be the states that never adopt, or all those that have not adopted *yet*. The second group is larger, 25 states instead of 10 in the year 2008. It also asks for more: the coming wave must have run parallel too. After the last wave has started, only the never-treated are left. If there are none, the effects of those years cannot be learned from these data, and an honest package prints nothing there.

All this is for a treatment that lasts. For laws that are repealed, or raised in steps, de Chaisemartin and D'Haultfœuille give event studies that rest on parallel trends as well [@dechaisemartin2026].

## Now choose the average

Twenty-seven numbers make no headline. Averaging them is your decision now, taken in the open.

| Your question | Average over | True answer here |
|---|---|---|
| What did the law do where and when it was in force? | all 27 cells, by number of states | 1.90 |
| What does it do in its fifth year? | both waves, fifth year | 1.00 |
| What did each version of the law do while watched? | each wave by itself | 2.70 and 0.55 |
| What did it add in 2015? | both waves, that year | 2.05 |

Four questions, four numbers, all correct. The two-way coefficient was a fifth number that answered none of them.

::: pitfall The average that jumps when somebody leaves
Follow the average gain by years since the law. It climbs gently to 2.0 in the tenth year. In the eleventh it is 3.3. The law did not improve overnight. Only the first wave has been watched for eleven years, so the weak second wave has dropped out of the average. Print the number of states behind every point, or keep the same waves in all of them.
:::

::: practice In this order
1. Decide which average answers your question, and write it down before you see the cells.
2. Say who the controls are, and until when they stay untreated.
3. Get standard errors by [drawing whole states again](/lab/statistical-foundations-simulation-asymptotics/#foundations-simulation-bootstrap-guide), not rows. The states are what was treated.
:::

```python check
import numpy as np
year = np.arange(2001, 2021)
law = np.repeat([2004, 2011, 9999], [15, 15, 10])
a = np.repeat([0.3, 0.1, 0.0], [15, 15, 10])[:, None]
gain = a*np.clip(year - law[:, None] + 1, 0, None)
D = gain > 0
r = D - D.mean(1, keepdims=True) - D.mean(0) + D.mean()
assert round(gain[D].mean(), 2) == 1.90
assert round((r*gain).sum()/(r*D).sum(), 2) == 0.07
def att(g, t):
    c = gain[:, year == t] - gain[:, year == g - 1]
    return c[law == g].mean() - c[law > t].mean()
assert np.isclose(att(2004, 2008), 1.5) and (law > 2008).sum() == 25
cells = [(g, t) for g in (2004, 2011) for t in range(g, 2021)]
assert len(cells) == 27 and np.isclose(np.mean([att(*c) for c in cells]), gain[D].mean())
age = lambda h: np.mean([att(g, t) for g, t in cells if t - g == h])
assert np.isclose(age(4), 1.0) and np.isclose(age(9), 2.0) and np.isclose(age(10), 3.3)
assert np.isclose(np.mean([att(2004, 2015), att(2011, 2015)]), 2.05)
assert np.isclose(gain[:15][D[:15]].mean(), 2.7) and np.isclose(gain[15:30][D[15:30]].mean(), 0.55)
```

=== read | did-modern-leads | A warning that means nothing
skills: did.event-study, did.group-time-effects
minutes: 8
level: advanced

Before anybody believes the gains, they ask about the years before the law. So you run the usual event study: two-way fixed effects, with a dummy for every year before and after adoption, except the last year before. On the forty states, still without noise, it says this.

| Years before the law | 10 | 8 | 6 | 4 | 3 | 2 | 1 |
|---|---|---|---|---|---|---|---|
| Two-way event study | 0.74 | 0.70 | 0.53 | 0.49 | 0.07 | 0.03 | 0 |
| The truth | 0 | 0 | 0 | 0 | 0 | 0 | 0 |

States that went on to pass the law had, it seems, been losing ground for years. A referee would stop reading here. But in this world every state runs on exactly the same trend. There is no pre-trend. The regression made one.

How can years *before* the law pick up anything, when nothing had happened yet? Because the regression has to explain all years at once. It allows one path of effects for everybody. The two waves follow two paths, and what does not fit is pushed into whatever coefficients have room for it. Some of them stand before the law.

::: statement Leads and lags borrow from each other
Let parallel trends and no anticipation hold exactly. Let $\tau_{g,k}$ be the average effect on wave $g$, $k$ periods after it adopts, with $\tau_{g,k} = 0$ for $k < 0$. Some units are never treated. In a two-way regression with a dummy for every relative period but $-1$, the coefficient of relative period $h$ has expectation

$$ {#eq:mix}
\E[\hat\beta_h] = \sum_{g}\sum_{k} \omega^{h}_{g,k}\,\tau_{g,k}, \qquad \sum_g \omega^{h}_{g,k} = \ind{k = h}
$$

for every $k$ but the base, $-1$. The weights $\omega$ depend on who adopts when, never on an outcome.
:::

::: proof One auxiliary regression for each cell
Let $R_{g,k}$ be the dummy that is 1 for units of wave $g$ in their relative period $k$. Without treatment the outcome is a unit effect plus a period effect. So the expected outcome is those two plus $\sum_{g,k} R_{g,k}\,\tau_{g,k}$.

Least squares is linear in the outcome. So the coefficient on relative period $h$ is $\sum_{g,k}\omega^h_{g,k}\,\tau_{g,k}$, where $\omega^h_{g,k}$ is the coefficient you would get with $R_{g,k}$ itself as the outcome. Unit and period effects are among the regressors, so they contribute nothing.

Now add up over the waves. $\sum_g R_{g,k}$ is the dummy of relative period $k$, which is one of the regressors. A regression explains its own regressor perfectly: coefficient 1 on itself and 0 on all others. So the weights sum to 1 when $k = h$, and to 0 otherwise. The omitted period $-1$ has no effect to weigh, because nobody anticipates. If somebody did, it would enter every dot with a minus, as in [module 4](/lab/difference-in-differences/#did-event-study-02).
:::

The second half of [eq:mix] is the useful one. If every wave follows the *same* path, then $\tau_{g,k}$ does not depend on $g$. The foreign weights cancel, and the event study is right. That is why growing effects alone do not spoil it, though they ruined the single coefficient of the last module. Let the waves differ, and the foreign weights no longer cancel. Sun and Abraham proved this, and warned that an apparent pre-trend can come from differing effects alone [@sun2021].

**The repair** is to build the event study from the clean cells of the last lesson. For each year since the law, average the group-time effects of the waves seen at that age, each wave weighted by its number of states. Do the same for the years before: compare each earlier year with the last one before the law. Sun and Abraham do it inside one regression, with a dummy for every wave at every age. With never-treated controls and no covariates the two roads give the same numbers, to the last digit.

::: pitfall What is each dot measured from?
The old plot measures every dot from the last year before the law. Some new packages do not. One of them, left to its defaults, draws leads as changes from one year to the next. Only its lags are measured from the last year before the law. If the groups drift apart along a straight line, the old plot shows a straight line. The new one shows flat leads, and then a kink exactly at the law [@roth2026]. A kink is what readers take for an effect. Ask your package for one base year everywhere, and name it under the figure. In R's `did` the option is `base_period = "universal"`, in Stata's `csdid` it is `long2`.

One base is not enough if every unit is treated in the end. Years since the law are the year less the date, and both have their dummies already. So a straight line can be added to all the dots, and the regression fits as well as before. The software then drops a second dot of its own choice, and that choice tilts the picture.
:::

::: practice Read leads in this order
- Is there more than one adoption date? Then do not judge leads from a two-way regression.
- Which base does each dot use? Say so in the note.
- Only then ask whether the leads are near zero, and what that can prove. [Module 4](/lab/difference-in-differences/#did-event-study-02) does that.
:::

```python check
import numpy as np
year = np.arange(2001, 2021)
law = np.repeat([2004, 2011, 9999], [15, 15, 10])
age = year - law[:, None]
out = lambda a: a - a.mean(1, keepdims=True) - a.mean(0) + a.mean()
ages = [h for h in range(-10, 17) if h != -1]
X = np.column_stack([out((age == h)*1.0).ravel() for h in ages])
def event(gain):
    b = np.linalg.lstsq(X, out(gain).ravel(), rcond=None)[0]
    return dict(zip(ages, b))
grow = lambda e, l: np.repeat([e, l, 0.0], [15, 15, 10])[:, None]*np.clip(age + 1, 0, None)
b = event(grow(0.3, 0.1))
assert [round(b[-k], 2) for k in (10, 8, 6, 4, 3, 2)] == [0.74, 0.70, 0.53, 0.49, 0.07, 0.03]
same = event(grow(0.3, 0.3))
assert max(abs(same[-k]) for k in range(2, 11)) < 1e-9 and np.isclose(same[4], 1.5)
# one regression with a dummy a wave and age, against group-time effects
rng = np.random.default_rng(1)
y = grow(0.3, 0.1) + rng.normal(size=(40, 20))
cell = [(g, t) for g in (2004, 2011) for t in range(2001, 2021) if t != g - 1]
W = np.column_stack([out(((law == g)[:, None] & (year == t))*1.0).ravel() for g, t in cell])
sa = dict(zip(cell, np.linalg.lstsq(W, out(y).ravel(), rcond=None)[0]))
def att(g, t):
    c = (y[:, year == t] - y[:, year == g - 1])[:, 0]
    return c[law == g].mean() - c[law == 9999].mean()
assert all(np.isclose(sa[c], att(*c)) for c in cell)
# without the never-treated a straight line through the dots changes nothing
last = law < 9999
out30 = lambda a: a - a.mean(1, keepdims=True) - a.mean(0) + a.mean()
Z = np.column_stack([out30((age[last] == h)*1.0).ravel() for h in ages])
assert np.abs(Z @ (np.array(ages) + 1.0)).max() < 1e-9
assert np.abs(X @ (np.array(ages) + 1.0)).max() > 0.1
```

=== code | did-modern-cells | Twenty-seven small experiments
skills: did.group-time-effects
minutes: 12
level: advanced

The same forty states, now with noise. Each group-time effect is one line of code. Average them by years since the law, get standard errors by drawing whole states again, and lay the old event study over the new one. In which years do you expect the two to part?

```python
import numpy as np
import matplotlib.pyplot as plt

rng = np.random.default_rng(22)
year = np.arange(2001, 2021)
# Fifteen states with the full law, fifteen with a weak one, ten without.
starts, size = np.array([2004, 2011, 9999]), np.array([15, 15, 10])
law = np.repeat(starts, size)
a_year = np.repeat([0.3, 0.1, 0.0], size)
age = year - law[:, None]
gain = a_year[:, None]*np.clip(age + 1, 0, None)
staff = (rng.normal(20, 3, (40, 1)) + 0.2*(year - 2001) + gain
         + rng.normal(0, 0.5, (40, 20)))
ages = np.arange(-10, 17)

def wave_means(staff):
    return np.stack([staff[..., law == g, :].mean(-2) for g in starts], -2)

def clean_path(mean):
    # ATT(g, t): the wave's change since the last year before its law,
    # less that of the states that have no law in either year.
    path = np.zeros(mean.shape[:-2] + (len(ages),))
    count = np.zeros(len(ages))
    for w, g in enumerate(starts[:2]):
        change = mean - mean[..., [g - 1 - 2001]]
        for t in year:
            free = starts > max(t, g - 1)
            free[w] = False
            c = change[..., t - 2001]
            others = c[..., free] @ size[free]/size[free].sum()
            path[..., t - g + 10] += size[w]*(c[..., w] - others)
            count[t - g + 10] += size[w]
    return path/count

path = clean_path(wave_means(staff))
# Three hundred samples of whole states, drawn again within each wave.
pick = np.hstack([rng.choice(np.flatnonzero(law == g), (300, k))
                  for g, k in zip(starts, size)])
se = clean_path(wave_means(staff[pick])).std(0)

# The usual event study: a dummy for every age but the last one before.
out = lambda a: a - a.mean(1, keepdims=True) - a.mean(0) + a.mean()
keep = ages != -1
X = np.column_stack([out((age == h)*1.0).ravel() for h in ages[keep]])
usual = np.zeros(len(ages))
usual[keep] = np.linalg.lstsq(X, out(staff).ravel(), rcond=None)[0]

true = np.array([gain[age == h].mean() for h in ages])
print("years since the law   clean    (se)   two-way   true")
for h in (-8, -5, 0, 4, 9, 10):
    i = h + 10
    print(f"{h:19d} {path[i]:7.2f}  ({se[i]:.2f}) {usual[i]:9.2f} "
          f"{true[i]:6.2f}")

plt.figure(figsize=(6, 3.7))
plt.fill_between(ages, path - 1.96*se, path + 1.96*se, color="C1",
                 alpha=0.25, lw=0)
plt.plot(ages, path, color="C1")
plt.plot(ages, usual, "--", color="C2")
plt.plot(ages, true, ":", color="C3")
plt.axvline(-0.5, color="C3", lw=0.8)
plt.text(16, 1.4, "clean cells", color="C1", ha="right")
plt.text(16, 0.75, "two-way regression", color="C2", ha="right")
plt.text(16, 0.1, "truth, dotted", color="C3", ha="right")
plt.xlabel("years since the law")
plt.ylabel("staff a shop")
```

Before the law the clean path moves around zero, inside its band. The two-way path floats well above it for years. After the law the two are close for a decade. That is no comfort: a reader who looks at the leads first will throw away a sound design.

The step at year ten is not an effect. Fifteen states with the weak law leave the average there.

```python check
assert (abs(path[:9]) < 1.96*se[:9]).all()
assert usual[:6].mean() > 0.4 and abs(path[:6].mean()) < 0.2
assert path[20] - path[19] > 0.9
```

=== read | did-modern-impute | Fill in the column
skills: did.imputation
minutes: 10
level: advanced

Go back to the column nobody has. For every state and year under the law, one number is missing: staff without the law. Until now you borrowed a *change* for it. There is a more direct way. Predict the number.

Take only the cells without a law: every state before its date, and the never-treated in all years. On those cells fit a state effect and a year effect. Then use the two to predict every treated cell. What is left between the staff you see and the staff you predicted is the gain, cell by cell. Average the gains as you like.

This is called **imputation**. On the forty states it takes four lines, and it is the next stage.

::: statement The imputation estimator
Suppose that $\E[y_{it}(0)] = \alpha_i + \lambda_t$ for every unit and period, and that nobody anticipates the treatment or feels that of others. Treatment, once begun, lasts. Every unit is seen untreated at least once, and in every period some unit is untreated.

1. By least squares, fit $\alpha_i$ and $\lambda_t$ on the untreated cells only.
2. For a treated cell, set $\hat y_{it}(0) = \hat\alpha_i + \hat\lambda_t$ and $\hat\tau_{it} = y_{it} - \hat y_{it}(0)$.
3. Average the $\hat\tau_{it}$ with any weights you choose in advance.

The result is unbiased for the same average of the true effects. If the errors have constant variance and are uncorrelated, no other linear unbiased estimator has a smaller variance when the effects are left free.
:::

::: proof A dummy for every treated cell
**Unbiased.** Because treatment lasts, all units are untreated in the first period. That period links them, so the untreated cells pin down every sum $\alpha_i + \lambda_t$. These cells follow $\alpha_i + \lambda_t$ plus error, and least squares on them is unbiased. Hence $\E[\hat y_{it}(0)] = \E[y_{it}(0)]$, and $\E[\hat\tau_{it}] = \tau_{it}$.

**Best.** Leave the effects free: every treated cell has its own $\tau_{it}$. The model for all cells is then a linear regression with unit effects, period effects, and one dummy for each treated cell. By the Gauss–Markov theorem its least-squares estimator is the best linear unbiased one, under the error assumption above.

It remains to see that this is imputation. A cell with its own dummy is fitted perfectly, whatever $\alpha$ and $\lambda$ are. It adds nothing to the sum of squares, so $\alpha$ and $\lambda$ are chosen by the untreated cells alone. That is the first step. The dummy's coefficient is what closes the gap, $y_{it} - \hat\alpha_i - \hat\lambda_t$. That is the second.
:::

Borusyak, Jaravel and Spiess proved the general result [@borusyak2024]. Gardner reaches the same estimates in two stages [@gardner2022]. Wooldridge shows that they also come out of one pooled regression, if it is given enough interactions [@wooldridge2025]. Dube, Girardi, Jordà and Taylor keep the clean controls and run one regression for each year since the law [@dube2025]. These are the [local projections](/lab/vector-autoregression/#var-projections-idea) of another course.

## Two honest methods, two pasts

Both methods use clean controls. They differ in what they call "before". Group-time effects measure from one year, the last before the law. Imputation measures from the average of *all* earlier years. Everything else follows from that.

| If in your data | the last year before is | all years before are |
|---|---|---|
| shocks fade at once | a noisy base | the better base |
| shocks last for years | the better base | a stale base |
| the groups drift apart slowly | less biased | more biased, the past is further away |
| the law is felt a year early | spoiled | spoiled a little, by one year in many |

Nobody can choose for you from the armchair. Look at the residuals of the untreated cells: do they remember last year? That one number, their correlation from year to year, tells you which base is sharper. But it comes out too low when the years are few, because a state's own mean takes part of the memory with it. With ten years a true 0.5 shows as 0.3. The course on [panel data](/lab/panel-fixed-random-effects/#panel-dynamic-idea) explains why. The dial below shows where the balance tips.

::: pitfall A free lunch with a bill
Imputation has the smaller standard errors in many tables, and authors like it for that. It buys them with a stronger assumption: parallel trends in *every* earlier year, not only since the last one. If the two methods disagree, the early years are telling you something. Drop them, one after the other, and watch.
:::

::: practice What a referee asks for in 2026
- The main estimate with clean controls, by a method named in the text with its base period.
- The other method beside it. Agreement is worth a sentence, disagreement a paragraph.
- The number of units behind each average, and errors that respect the units treated.
- The guide by Baker, Callaway, Cunningham, Goodman-Bacon and Sant'Anna, for everything this page leaves out [@baker2026].
:::

```python check
import numpy as np
rng = np.random.default_rng(10)
# memory 0.5, ten untreated years, state and year means taken out
e = np.empty((40, 200, 10))
e[..., 0] = rng.normal(size=(40, 200))/np.sqrt(0.75)
for t in range(1, 10):
    e[..., t] = 0.5*e[..., t - 1] + rng.normal(size=(40, 200))
z = e - e.mean(2, keepdims=True) - e.mean(1, keepdims=True)
z += e.mean((1, 2), keepdims=True)
seen = (z[..., 1:]*z[..., :-1]).sum()/(z[..., :-1]**2).sum()
assert abs(seen - 0.3) < 0.03
```

=== codechallenge | did-modern-fill | Predict the staff nobody saw
skills: did.imputation
minutes: 13
level: advanced

Eighteen states over twelve years, some with the law. Learn the state and year effects from the cells without a law. With them fill in the missing column for every cell, as `without`. Average what is left over the treated cells as `gain`. The regressors are ready: `X` has one dummy a state and one a year.

```python starter
import numpy as np

rng = np.random.default_rng(3)
states, years = 18, 12
starts = np.repeat([4, 8, 99], 6)
state = np.repeat(np.arange(states), years)
year = np.tile(np.arange(years), states)
lawful = year >= starts[state]
added = np.where(lawful, 0.5*(year - starts[state] + 1), 0)
staff = (rng.normal(20, 3, states)[state] + 0.3*year + added
         + rng.normal(0, 0.2, len(state)))
X = np.column_stack([state == s for s in range(states)]
                    + [year == t for t in range(1, years)]).astype(float)

# fit on the cells without a law, predict all of them
without = ...
gain = ...
```

```python tests
b = np.linalg.lstsq(X[~lawful], staff[~lawful], rcond=None)[0]
assert np.shape(without) == staff.shape, "without: one number a cell"
everywhere = X @ np.linalg.lstsq(X, staff, rcond=None)[0]
assert not np.allclose(without, everywhere), (
    "you fitted on treated cells too: their gains leak into the column")
assert np.allclose(without, X @ b), "fit where there is no law"
right = (staff - X @ b)[lawful].mean()
assert np.isclose(gain, right), "average over the treated cells only"
naive = staff[lawful].mean() - staff[~lawful].mean()
print(f"imputed gain {gain:.2f}, true gain {added[lawful].mean():.2f}")
print(f"treated less untreated cells would have said {naive:.2f}")
```

```python solution
import numpy as np

rng = np.random.default_rng(3)
states, years = 18, 12
starts = np.repeat([4, 8, 99], 6)
state = np.repeat(np.arange(states), years)
year = np.tile(np.arange(years), states)
lawful = year >= starts[state]
added = np.where(lawful, 0.5*(year - starts[state] + 1), 0)
staff = (rng.normal(20, 3, states)[state] + 0.3*year + added
         + rng.normal(0, 0.2, len(state)))
X = np.column_stack([state == s for s in range(states)]
                    + [year == t for t in range(1, years)]).astype(float)

# fit on the cells without a law, predict all of them
b = np.linalg.lstsq(X[~lawful], staff[~lawful], rcond=None)[0]
without = X @ b
gain = (staff - without)[lawful].mean()
```

hint: `X[~lawful]` and `staff[~lawful]` are the rows without a law.
hint: `np.linalg.lstsq(X[~lawful], staff[~lawful], rcond=None)[0]` gives the effects. Multiply all of `X` by them.
hint: `(staff - without)[lawful].mean()` averages what is left where the law is in force.
success: The missing column is filled, by states and years that never had a reason to lie about it.

=== interactive | did-modern-past | Which past do you trust?
skills: did.imputation, did.group-time-effects
minutes: 7
level: advanced
param: memory | How much of a shock is left a year later | 0 to 0.95 by 0.05 | 0.2
param: before | Years observed before the law | 2 to 15 by 1 | 10
param: after | Year since the law, first is 1 | 1 to 8 by 1 | 1

Both lines are exact. They show how far each method strays from the truth on average, for every possible memory of the shocks. Start with a memory of 0.2 and ten years of history. Then let shocks last longer. Where do the lines cross, and what moves the crossing?

```python
import numpy as np
import matplotlib.pyplot as plt

memory, before, after = {{memory}}, int({{before}}), int({{after}})
periods = before + after

def spread(base, memory):
    # The effect of year `after` is the last outcome less the base.
    w = -base
    w[-1] += 1
    lag = np.abs(np.subtract.outer(np.arange(periods), np.arange(periods)))
    # new shocks have variance 1, and `memory` of each survives a year
    cov = memory**lag/(1 - memory**2)
    return np.sqrt(w @ cov @ w)

last, every = np.zeros(periods), np.zeros(periods)
last[before - 1] = 1
every[:before] = 1/before

grid = np.linspace(0, 0.95, 96)
plt.figure(figsize=(6, 3.7))
for base, name, color in ((last, "last year before", "C1"),
                          (every, "all years before", "C0")):
    line = [spread(base.copy(), m) for m in grid]
    plt.plot(grid, line, color=color)
    plt.text(0.96, line[-1], name, color=color, va="center")
plt.axvline(memory, color="C3", ls=":")
plt.xlim(0, 1.25)
plt.xticks([0, 0.2, 0.4, 0.6, 0.8])
plt.xlabel("how much of a shock is left a year later")
plt.ylabel("spread of the estimate")
a, b = spread(last.copy(), memory), spread(every.copy(), memory)
better = "all years before" if b < a else "the last year before"
print(f"last year {a:.2f}, all years {b:.2f}: {better} is sharper here")
```

In the first year after the law the two are level when about half of a shock survives a year. For later years the crossing moves to the right: to two thirds in the second year and four fifths in the fourth. The distance back to any base grows, and averaging helps more. With shocks that never fade, the average of ten years is almost twice as noisy in the first year as the last year alone.

```python check
from scipy.optimize import brentq
def pair(m, before, after):
    n = before + after
    lag = np.abs(np.subtract.outer(np.arange(n), np.arange(n)))
    cov = m**lag/(1 - m**2) if m < 1 else np.minimum.outer(
        np.arange(n), np.arange(n)) + 1.0
    out = []
    for first in (before - 1, 0):
        w = np.zeros(n)
        w[first:before] = -1/(before - first)
        w[-1] += 1
        out.append(np.sqrt(w @ cov @ w))
    return out
level = lambda k: brentq(lambda m: np.diff(pair(m, 10, k))[0], 1e-6, 0.9999)
assert [round(level(k), 2) for k in (1, 2, 4)] == [0.47, 0.66, 0.80]
one, all_years = pair(1, 10, 1)
assert 1.9 < all_years/one < 2
```

=== read | did-modern-dose | More Sundays, fewer jobs?
skills: did.treatment-dose
minutes: 9
level: advanced

Some laws are not on or off. They come in doses. Ten states let their shops open on ten Sundays a year, ten others on forty, and ten on none. Set against the states with none, staff rises by 3.0 a shop where ten Sundays are allowed, and by 2.0 where forty are.

Do thirty more Sundays cost a job? The usual regression has state effects, year effects, and the number of Sundays in place of a dummy. It says that one more Sunday adds 0.031.

In this world every state gains from every Sunday. On the coast, where visitors fill the shops, a Sunday adds 0.30. The coast allows only ten, because its unions held out. Inland a Sunday adds 0.05. There nobody objected, and the states allow forty. The regression's 0.031 is **smaller than both**.

The trends are exactly parallel. Something else is not.

::: statement What a dose tells you
Every unit takes a dose $d_i \ge 0$ at the same date and keeps it. Some take none. Let $\text{ATT}(a \mid b)$ be the average effect that dose $a$ has, or would have, on the units that took dose $b$. Nobody anticipates the treatment or feels that of others. Without it, all dose groups would have moved in parallel. Then for every dose $b > 0$

$$ {#eq:dose}
\E[\Delta y_i \mid d_i = b] - \E[\Delta y_i \mid d_i = 0] = \text{ATT}(b \mid b).
$$

For two doses $a < b$, the step from one of these effects to the next is

$$ {#eq:step}
\begin{aligned}
\text{ATT}(b \mid b) &- \text{ATT}(a \mid a)\\
={}& \text{ATT}(b \mid b) - \text{ATT}(a \mid b)\\
&+ \text{ATT}(a \mid b) - \text{ATT}(a \mid a).
\end{aligned}
$$

The second line is what the larger dose did, compared with the smaller, for the units that took it. The third is how differently the two groups answer the same small dose.
:::

::: proof One group at a time
Take only the units with dose $b$ and the units with none. They are the two groups of [module 1](/lab/difference-in-differences/#did-idea-02), and the theorem there gives the average effect of what the first group got. That is [eq:dose].

For [eq:step], add and subtract $\text{ATT}(a \mid b)$, the effect of the smaller dose on the units that took the larger one. Nobody ever sees that number.
:::

::: example Four cells, two of them empty
| Staff added | by ten Sundays | by forty Sundays |
|---|---|---|
| on the coast | 3.0, seen | 12.0, never seen |
| inland | 0.5, never seen | 2.0, seen |

Along a row, more Sundays do more. You see one cell in each row. The step from 3.0 to 2.0 crosses from the first row to the second. It is +1.5, what thirty more Sundays did inland, plus −2.5, what the same ten Sundays do less inland than on the coast.
:::

Parallel trends is a claim about life *without* the treatment. It does not say who gains more from it. And doses are seldom drawn by lot. Those who expect much of a treatment, or pay little for it, take more. To read a slope you need a stronger claim: units with different doses would have answered the same dose alike.

Callaway, Goodman-Bacon and Sant'Anna worked this out. Their paper appeared in the American Economic Review in December 2026 [@callaway2026]. They also show that the two-way coefficient has several readings, and that none of them makes it a good summary.

::: practice Doses, read safely
- Draw one dot for every dose, against the units with none. Each dot is the effect on those who took that dose, and it is safe to print.
- Read no slope from dot to dot unless you can say why the groups would answer alike. A formula that hands out the doses may be a reason. A choice is not.
- Does nobody have a dose of zero? Then the single dots are lost too. Only steps between groups remain, with both parts in them.
:::

```python check
import numpy as np
n, doses, each = (10, 10, 10), (0, 10, 40), (0, 0.30, 0.05)
d, g = np.repeat(doses, n), np.repeat(each, n)
year = np.arange(10)
D = np.outer(d, year >= 5)*1.0
y = np.outer(g*d, year >= 5) + 0.2*year
y = y + np.random.default_rng(0).normal(20, 3, (30, 1))
r = D - D.mean(1, keepdims=True) - D.mean(0) + D.mean()
b = (r*y).sum()/(r*D).sum()
assert round(b, 3) == 0.031 and b < min(0.30, 0.05)
change = y[:, 5:].mean(1) - y[:, :5].mean(1)
att = [change[d == k].mean() - change[d == 0].mean() for k in (10, 40)]
assert np.allclose(att, [3.0, 2.0])
assert np.isclose(0.05*40 - 0.05*10, 1.5) and np.isclose(0.05*10 - 3.0, -2.5)
assert np.isclose(1.5 - 2.5, att[1] - att[0]) and np.isclose(0.30*40, 12)
```

=== interactive | did-modern-sundays | Two dots on two different lines
skills: did.treatment-dose
minutes: 6
level: advanced
param: coast | Staff that one Sunday adds on the coast | 0 to 0.4 by 0.05 | 0.3
param: inland | Staff that one Sunday adds inland | 0 to 0.4 by 0.05 | 0.05
param: never | States that allow no Sunday | 2 to 30 by 1 | 10

The coast took ten Sundays, the inland states forty. Each thin line shows what any number of Sundays would do for one group. You see one dot of each. Make the two groups alike first, and look at the regression. Then set the coast to 0.4 and the inland states to 0. Nobody loses. What does the regression say?

```python
import numpy as np
import matplotlib.pyplot as plt

coast, inland, never = {{coast}}, {{inland}}, int({{never}})

# ten states on the coast, ten inland, and those that allow none
dose = np.repeat([10, 40, 0], [10, 10, never])
gain = np.repeat([10*coast, 40*inland, 0], [10, 10, never])
# with one date, two-way fixed effects is a line through the changes
slope, start = np.polyfit(dose, gain, 1)

x = np.array([0, 44])
plt.figure(figsize=(6, 3.8))
plt.plot(x, coast*x, color="C3", ls="--", lw=1)
plt.plot(x, inland*x, color="C3", ls="--", lw=1)
plt.plot(x, start + slope*x, color="C1", lw=2)
plt.plot([0, 10, 40], [0, 10*coast, 40*inland], "o", color="C0", ms=9)
top = 1.3*max(10*coast, 40*inland, 1)
plt.ylim(-0.22*top, top)
plt.text(11.5, 10*coast, "coast", color="C0", va="center")
plt.text(40, 40*inland - 0.06*top, "inland", color="C0", ha="center",
         va="top")
plt.text(25, start + (25*slope + 0.05*top), "regression", color="C1",
         ha="center")
plt.xlabel("Sundays allowed in a year")
plt.ylabel("staff added a shop")
print(f"one more Sunday, by the regression: {slope:+.3f}")
print(f"in truth: coast {coast:+.2f}, inland {inland:+.2f}")
```

When both groups answer alike, the dots lie on one line and the regression finds it. Everywhere else it joins dots that belong to different lines. Its slope can lie below both true ones, above both, or point down when nobody loses.

```python check
def fitted(c, i, n=10):
    d = np.repeat([10, 40, 0], [10, 10, n])
    return np.polyfit(d, np.repeat([10*c, 40*i, 0], [10, 10, n]), 1)[0]
assert np.isclose(fitted(0.2, 0.2), 0.2) and fitted(0.4, 0) < 0
assert fitted(0.3, 0.05) < 0.05 and fitted(0.05, 0.3) > 0.3
```

=== quiz | did-modern-falling | Falling before the law
skills: did.event-study
minutes: 4
level: advanced

Hospitals join a buying group in five different years. A two-way event study of their costs shows leads of 3.1, 2.4 and 1.2 per cent. They stand for the fourth, third and second year before joining, all with small standard errors. What is the best next step?

- [ ] Drop the design, because costs were already falling before the hospitals joined. :: Perhaps they were. But with five dates this regression can show such a fall when there is none.
- [ ] Add a linear trend for each hospital, to absorb the fall. :: That repairs a picture whose message you have not yet read, and it can absorb part of the effect.
- [ ] Report only the years after joining. :: Hiding the leads hides the question from the reader, not from the data.
- [x] Rebuild the leads from clean comparisons, wave by wave, and look again. :: If they vanish, the regression made them. If they stay, the pre-trend is real.
hint: What else can move a lead when dates differ?
explain: Leads from a two-way regression with several dates carry the effects of other years whenever waves respond differently. Clean leads can only show trends, or anticipation.

=== numeric | did-modern-hand | One cell by hand
skills: did.group-time-effects
minutes: 5
level: advanced

Average staff a shop. Compute the effect of the law on the states of 2011 in the year 2013, with every control that is clean and no other.

| States | 2010 | 2011 | 2012 | 2013 |
|---|---|---|---|---|
| law in 2004 | 21.0 | 21.9 | 22.9 | 24.0 |
| law in 2011 | 18.0 | 18.6 | 19.3 | 20.1 |
| law in 2013 | 17.0 | 17.2 | 17.5 | 18.6 |
| never | 16.0 | 16.3 | 16.5 | 16.9 |

answer: 1.2
tol: 0.01
hint: Measure from 2010. In 2013 the states of 2013 have the law themselves.
explain: The wave gains 20.1 − 18.0 = 2.1. Only the never-treated states are without a law in both 2010 and 2013, and they gain 0.9. So the effect is 1.2. For 2012 the states of 2013 would have been clean too.

```python check
answer = (20.1 - 18.0) - (16.9 - 16.0)
```

=== match | did-modern-tools | Five tools, five ways to fill the gap
skills: did.group-time-effects, did.imputation
minutes: 5
level: advanced

Each method answers "what would have happened without it?" in its own way. Match them.

Group-time effects (Callaway and Sant'Anna) => Each wave and period against units untreated so far, from the last period before
Interaction-weighted event study (Sun and Abraham) => One regression, a dummy for every wave at every age, averaged by wave size
Imputation (Borusyak, Jaravel and Spiess) => Unit and period effects learned from untreated cells, then used to predict the treated
Two-way fixed effects => One coefficient that also learns from controls which are already treated
Local projections with clean controls (Dube, Girardi, Jordà and Taylor) => A separate regression for each horizon, on newly treated units and units without treatment

=== quiz | did-modern-more | Four more millions
skills: did.treatment-dose
minutes: 4
level: advanced

Towns choose to apply for a grant of 1 million or of 5. Set against towns without a grant, the small one brought 40 jobs and the large one 90. "Four more millions buy 50 jobs," says the minister. Without grants, all towns would have moved in parallel. What else must be true?

- [ ] Every million must bring the same number of jobs. :: The minister compares two grants. The path between them may bend as it likes.
- [x] The towns with 5 million would have gained 40 from 1 million too. :: Only then is 90 − 40 the work of the larger grant.
- [ ] Both kinds of town must have had equally many jobs before the grants. :: Levels may differ. The question is how a town answers a grant.
- [ ] Nothing: 90 − 40 is 50. :: The 40 happened in one set of towns and the 90 in another.
hint: Whose 40 is it, and whose 90?
explain: Parallel trends give the effect of each grant on the towns that got it. The step between two grants also holds the difference between the towns. Those that ask for 5 million may be those with the most to build.

=== case | did-modern-merger | Announced a year ahead
skills: did.group-time-effects, did.imputation
minutes: 8
level: advanced

You study 60 hospitals that merged in five waves between 2008 and 2016, and 200 that never merged. Mergers are announced about a year before they happen. Residuals of the untreated cells have a correlation of 0.8 from one year to the next. A colleague sends you this table for the price of a hospital stay, in per cent.

| Year since the merger | −4 | −3 | −2 | −1 | 0 | 1 | 2 |
|---|---|---|---|---|---|---|---|
| Clean cells, base: last year before | −1.9 | −2.1 | −2.0 | 0 | 1.1 | 2.0 | 3.2 |
| Standard error | (0.6) | (0.6) | (0.5) | | (0.4) | (0.6) | (0.7) |

step: What do the leads tell you?
- [ ] Prices of merging hospitals had been rising for years, so trends are not parallel. :: From year −4 to −2 they are level. All of the movement is between −2 and −1.
- [x] Prices moved by about 2 % in the year of the announcement. :: That was before the merger itself. The base year already contains part of the effect, so all other dots are measured from too high a point.
- [ ] Nothing, because leads can be contaminated when dates differ. :: That is true of a two-way regression. These are clean cells.
explain: Three level leads at −2 and a base at 0 is the signature of anticipation: one year is out of line, and it is the base.

step: What do you change?
- [x] Take year −2 as the base. :: It is the last year before anybody knew. Then year 2 shows a rise of about 5 %, and the leads are near zero.
- [ ] Nothing: 3.2 % in year 2 is the answer. :: It is the rise since the announcement year, and leaves out what the announcement did.
- [ ] Drop the merging hospitals that announced early. :: That chooses hospitals by their behaviour, and the rest anticipate too.
explain: Assume no effect before the announcement, not before the merger. Moving the base by one year adds about 2 points to every later effect.

step: Your colleague suggests imputation instead, "because it is more precise". With these hospitals?
- [ ] Yes: a theorem says that no linear unbiased estimator is more precise. :: The theorem asks for errors that are uncorrelated from year to year. These remember 80 %.
- [ ] Yes, because it does not need a base year. :: Its base is the average of all untreated years, the announcement year among them.
- [x] Probably not: the last clean year is the sharper base here. :: These shocks last. With a memory of 0.8 the recent year tells more about today than the distant past, at least for the first years after.
explain: Efficiency is a theorem with an assumption. The correlation of 0.8 says that the assumption does not hold here. Show both, and say why you prefer one.
