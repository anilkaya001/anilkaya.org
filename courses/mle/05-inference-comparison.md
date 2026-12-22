---
course: mle
module: inference-comparison
title: 5 · Robust inference and model comparison
summary: What a false law can still get right, how sure you may be of it, and which of two laws is closer.
---

=== read | mle-inference-comparison-guide | A false law, a true answer
skills: mle.mle-robust-inference, mle.model-comparison
minutes: 12
level: advanced

From 1974 to 1981 an experiment gave about 2,000 American households an insurance plan by lot [@arondine2013]. Some had free care. Others paid 95 per cent of each bill, up to a limit. The file has one row for each person and year.

| Plan | Person-years | Visits to a doctor | Variance | No visit at all |
|---|---|---|---|---|
| Free care | 6,822 | 3.55 | 24.6 | 22 % |
| Pays 95 per cent | 2,653 | 2.11 | 16.1 | 45 % |

The usual law for counts is the **Poisson law**, $P(y)=e^{-\mu}\mu^y/y!$ with $\mu=e^{x'\beta}$. It gives a group one number and no more: its variance must equal its mean. Here the variance is seven times the mean. The law also expects 3 per cent of the first group without a visit, and there are 22. This law is false beyond any doubt.

Its top says that free care brings 1.68 times as many visits. And that is right. The Poisson hill is highest where each $\mu$ stands at the average of its group, and 3.55 is 1.68 times 2.11. *An average does not need a law.*

::: statement What the top means when the law is false
Let the observations be independent draws from one truth. Let $\theta^*$ be the value with the highest *expected* log-likelihood under that truth. Among all the laws on offer, its law lies closest to the truth. Suppose that $\theta^*$ is unique and inside the range, and that the hill is smooth with a bend that can be inverted. Then in large samples

$$
\sqrt n\,(\hat\theta-\theta^*) \dto \N\big(0,\; B^{-1}\,\Omega\,B^{-1}\big) .
$$ {#eq:sandwich}

Here $B=-\E[\ell_i''(\theta^*)]$ is the bend and $\Omega=\E[s_is_i']$ the scatter of the slopes at $\theta^*$, both for one observation [@huber1967; @white1982]. If the law is true, then $\Omega=B$ and the variance is $B^{-1}$.
:::

"Closest" has a name. The expected gap between the log density of the truth and that of a law is the **Kullback–Leibler divergence**. It is zero only for the truth itself, by the [inequality of module 1](/lab/maximum-likelihood-numerical-econometrics/#mle-likelihood-guide).

::: proof Where the two slices of bread come from
At the top the slopes add up to zero. Expand their sum around $\theta^*$: $0 \approx \sum s_i(\theta^*) - nB(\hat\theta-\theta^*)$. So $\sqrt n(\hat\theta-\theta^*) \approx B^{-1}\cdot\frac{1}{\sqrt n}\sum s_i(\theta^*)$. Each slope has mean zero there, because the expected hill is level at its top. The sum is nearly normal with variance $\Omega$, and a $B^{-1}$ stands on each side of it. The equality $\Omega=B$ is the one of [module 2](/lab/maximum-likelihood-numerical-econometrics/#mle-score-information-guide), and its proof used the true law.
:::

::: statement When the false law still hits
Suppose that only the average is right: $\E[y\mid x]=e^{x'\beta_0}$. Then the expected Poisson hill has its top at $\beta_0$, whatever else is true of $y$ [@gourieroux1984]. It need not even be a count.
:::

::: proof One line
The Poisson slope is $\sum x_i\,(y_i-e^{x_i'\beta})$, and at $\beta_0$ every term has mean zero. The expected hill bends down everywhere if no column repeats the others, so this level place is its only top.
:::

Few laws have this gift. A regression in logs is a lognormal law, and it is right about the average of the log. That is not the log of the average, and the two drift apart when the scatter differs from group to group. The next lesson is a dial for it.

::: pitfall A percentage that depends on the unit
Zero has no logarithm, so many papers take $\log(1+y)$. Free care then raises visits by 9 per cent if you count them a month, and by 52 per cent if you count them a year. When a treatment changes the number of zeros, another unit can give any percentage you like [@chen2024]. The Poisson ratio stays at 1.68.
:::

## How sure?

| Taken from | Standard error of log 1.68 | 95 % range of the ratio |
|---|---|---|
| the bend, as if the law were true | 0.015 | 1.64 to 1.73 |
| the sandwich, row by row | 0.041 | 1.55 to 1.82 |
| the sandwich, family by family | 0.079 | 1.44 to 1.97 |

The bend believes that the variance is 3.55, and it is 24.6. The sandwich counts the scatter that is there. But it takes every row for a separate story, and here the same people return year after year. Worse, a plan was given to a whole family at once.

The file names no family. Yet neighbouring rows with the same insurance terms belong together, and 2,259 such runs stand in for the households. Add up the slopes inside each run before you square them, and the error doubles again. That is [clustering](/lab/ordinary-least-squares/#ols-robust-clusters), at the level at which the plans were given.

Is the sandwich a cure? Freedman asked what a correct error bar is worth around a number that means nothing [@freedman2006]. King and Roberts read a gap between the two errors as an alarm: this law is false, so what else does it get wrong [@king2015]? The visits show when each side has a point. Ask the Poisson law for the ratio of two averages, and it is right. Ask it how many people never see a doctor, and it says 3 per cent for 22. *The sandwich repairs the error bar. It never repairs the law.*

## Which of two laws is closer?

A negative binomial law lets the variance exceed the mean. Its top is 10,334 points higher, and its ratio is the same 1.68. Heights are a fair judge under three rules.

::: practice Before you compare two heights
- **The same data in the same unit.** A density is a height *per unit*. A law for $\log y$ must pay $\sum\log y_i$ before it may stand beside a law for $y$.
- **One law inside the other.** If the smaller law is true, twice the gap follows $\chi^2$, as long as the restriction lies inside the range. (The Poisson law sits at the edge of the negative binomial one, and there the table fails.) If only the average is right, use a [Wald test](/lab/maximum-likelihood-numerical-econometrics/#mle-penalised-three): the estimate over its sandwich error. By its heights, the Poisson law above finds effects that are not there: [a coin](/lab/maximum-likelihood-numerical-econometrics/#mle-inference-comparison-worked) will show you how often.
- **Neither inside the other.** Let $d_i$ be the difference of the two log heights of observation $i$. Its sum has a standard error like any other sum, so compare $\sum d_i/(\sqrt n\,\mathrm{sd}(d_i))$ with the normal curve [@vuong1989].
:::

The last test loses its footing when the two laws nearly coincide, and a repaired one exists [@shi2015]. To predict and not to test, use AIC or cross-validation, the subject of [module 7](/lab/maximum-likelihood-numerical-econometrics/#mle-penalised-idea).

```python check
import numpy as np
import statsmodels.api as sm
import warnings
warnings.simplefilter("ignore")
d = sm.datasets.randhie.load_pandas().data
plan = d["lncoins"].round(3)
free = ((plan == 0) & (d["idp"] == 0)).to_numpy()
pays = (plan == 4.564).to_numpy()
visits = d["mdvis"].to_numpy(float)
F, P = visits[free], visits[pays]
assert round(np.exp(4.564)) == 96 and (len(F), len(P)) == (6822, 2653)
assert (round(F.mean(), 2), round(P.mean(), 2)) == (3.55, 2.11)
assert (round(F.var(), 1), round(P.var(), 1)) == (24.6, 16.1)
assert round(F.var()/F.mean()) == 7 and 7 < P.var()/P.mean() < 8
assert round(100*(F == 0).mean()) == 22 and round(100*(P == 0).mean()) == 45
assert round(100*np.exp(-F.mean())) == 3
r = F.mean()/P.mean()
assert round(r, 2) == 1.68
bend = np.sqrt(1/F.sum() + 1/P.sum())
sand = np.sqrt(F.var()/len(F)/F.mean()**2 + P.var()/len(P)/P.mean()**2)
assert round(bend, 3) == 0.015 and round(sand, 3) == 0.041
span = lambda s: tuple(np.exp(np.log(r) + np.array([-1.96, 1.96])*s).round(2))
assert span(bend) == (1.64, 1.73) and span(sand) == (1.55, 1.82)
# a run of rows with the same insurance terms stands in for a family
terms = d[["lncoins", "idp", "lpi", "fmde"]]
run = (terms != terms.shift()).any(axis=1).cumsum().to_numpy()
assert run.max() == 2259
part = 0
for who in (free, pays):
    v = visits[who]
    part += (np.bincount(run[who], v - v.mean())**2).sum()/v.sum()**2
assert round(np.sqrt(part), 3) == 0.079 and span(np.sqrt(part)) == (1.44, 1.97)
for unit, told in ((1/12, 9), (1, 52)):
    gain = np.log1p(unit*F).mean() - np.log1p(unit*P).mean()
    assert round(100*(np.exp(gain) - 1)) == told, (unit, gain)
y = np.r_[F, P]
X = np.column_stack([np.ones(len(y)), np.r_[np.ones(len(F)), np.zeros(len(P))]])
poisson = sm.Poisson(y, X).fit(disp=0)
robust = sm.Poisson(y, X).fit(disp=0, cov_type="HC0")
assert np.isclose(poisson.params[1], np.log(r))
assert np.isclose(poisson.bse[1], bend) and np.isclose(robust.bse[1], sand)
nb = sm.NegativeBinomial(y, X).fit(disp=0)
assert round(nb.llf - poisson.llf) == 10334
assert round(np.exp(nb.params[1]), 2) == 1.68
```

=== interactive | mle-inference-comparison-lab | Two false laws for one cloud
skills: mle.mle-robust-inference
minutes: 7
level: advanced
param: d | How the scatter changes with size | −1 to 1 by 0.1 | 0.8
param: n | Trading partners | 500 to 4000 by 500 | 2000
param: draw | Another sample | 1 to 20 by 1 | 9

A country's trade grows one for one with the size of its partner: twice the size, twice the trade, on average. The scatter around that average may change with size too, and trade data are famous for it [@santossilva2006].

Two laws are fitted to the cloud. One is a regression in logs, with the same scatter everywhere. The other is a Poisson law, for numbers that are no counts at all. The small dots are partners, a thousand at most. The big ones are average trade in ten groups of size, and the true slope is 1.

Set the first dial to 0, then to both ends. After that draw other samples, and watch which line moves more.

```python
import numpy as np
import matplotlib.pyplot as plt

d, n = {{d}}, int({{n}})
rng = np.random.default_rng(int({{draw}}))
size = rng.uniform(0, 3, n)  # log of the partner's size
v = 1.6 + d*(size - 1.5)     # variance of the log of trade
noise = np.sqrt(v)*rng.normal(size=n) - v/2
trade = np.exp(size + noise)  # on average exp(size)

X = np.column_stack([np.ones(n), size])
logs = np.linalg.solve(X.T @ X, X.T @ np.log(trade))

poisson = np.array([np.log(trade.mean()), 0.0])
for _ in range(12):
    mu = np.exp(X @ poisson)
    poisson += np.linalg.solve(X.T @ (X*mu[:, None]), X.T @ (trade - mu))

print(f"regression in logs: slope {logs[1]:.2f}")
print(f"Poisson law:        slope {poisson[1]:.2f}")
print(f"the truth is 1.00; 1 - d/2 is {1 - d/2:.2f}")

plt.figure(figsize=(6, 3.7))
# at most a thousand dots, so that a phone draws them quickly
plt.plot(size[:1000], np.log(trade[:1000]), ".", color="C3", ms=2,
         alpha=0.6)
group = (size/0.3).astype(int)
means = [np.log(trade[group == g].mean()) for g in range(10)]
plt.plot(0.15 + 0.3*np.arange(10), means, "o", color="C0", ms=6)
ends = np.array([0, 3])
high, low = poisson @ [1, 3], logs @ [1, 3]
plt.plot(ends, poisson[0] + poisson[1]*ends, color="C1")
plt.plot(ends, logs[0] + logs[1]*ends, color="C2")
gap = max(0, 0.7 - abs(high - low))/2*np.sign(high - low)
plt.text(3.05, high + gap, "Poisson", color="C1", va="center")
plt.text(3.05, low - gap, "logs", color="C2", va="center")
plt.xlim(0, 3.6)
plt.ylim(-6, 7)
plt.xlabel("size of the partner, in logs")
plt.ylabel("trade, in logs")
```

At +1 the logs say about 0.5 and at −1 about 1.5. Average trade has not changed, only its scatter. Let the variance of the log rise by $d$ for each unit of size. Then the average log sinks by half of that, and the slope becomes $1-d/2$.

The Poisson law keeps its aim and pays for it. At 0 the logs are right as well, and from sample to sample they scatter half as much. At +1 the Poisson slope scatters nearly four times as much as the slope in logs. It is a wide shot at the right target, against a sure shot at the wrong one.

Even the sandwich is too hopeful there. A few giant trades decide the slope, and one sample shows too few of them. With 2,000 partners the 95 % interval holds the truth in 88 of 100 samples.

```python check
import numpy as np
def slopes(d, rng, n=2000):
    x = rng.uniform(0, 3, n)
    v = 1.6 + d*(x - 1.5)
    y = np.exp(x + np.sqrt(v)*rng.normal(size=n) - v/2)
    X = np.column_stack([np.ones(n), x])
    a = np.linalg.solve(X.T @ X, X.T @ np.log(y))
    b = np.array([np.log(y.mean()), 0.0])
    for _ in range(12):
        m = np.exp(X @ b)
        b = b + np.linalg.solve(X.T @ (X*m[:, None]), X.T @ (y - m))
    m = np.exp(X @ b)
    bread = np.linalg.inv(X.T @ (X*m[:, None]))
    var = bread @ (X.T @ (X*((y - m)**2)[:, None])) @ bread
    return a[1], b[1], abs(b[1] - 1) < 1.96*np.sqrt(var[1, 1])
rng = np.random.default_rng(3)
got = {d: np.array([slopes(d, rng) for _ in range(200)]) for d in (-1, 0, 1)}
assert 0.82 < got[1][:, 2].mean() < 0.93, got[1].mean(0)
for d, mean in ((-1, 1.5), (0, 1.0), (1, 0.5)):
    assert abs(got[d][:, 0].mean() - mean) < 0.02, got[d].mean(0)
    assert abs(got[d][:, 1].mean() - 1) < 0.05, got[d].mean(0)
wide = {d: got[d][:, 1].std()/got[d][:, 0].std() for d in got}
assert 1.6 < wide[0] < 2.4 and 3.1 < wide[1] < 4.6, wide
```

=== code | mle-inference-comparison-worked | A coin that sends people to the doctor
skills: mle.mle-robust-inference
minutes: 8
level: advanced

Toss a coin for each of the 9,475 person-years on the two plans, *after* the experiment is over. Heads cannot have changed how often anybody saw a doctor. Now let the Poisson law test whether it did.

Do that a thousand times, once with the error from the bend and once with the sandwich. Both tests claim to be wrong in 5 of 100. Write down your guess for each before you run it.

```python
import numpy as np
import matplotlib.pyplot as plt
import statsmodels.api as sm

d = sm.datasets.randhie.load_pandas().data
free = (d["lncoins"] == 0) & (d["idp"] == 0)
pays = d["lncoins"].round(3) == 4.564
y = d.loc[free | pays, "mdvis"].to_numpy(float)
n, rng = len(y), np.random.default_rng(1)
# neighbouring rows with the same insurance terms: one family
terms = d[["lncoins", "idp", "lpi", "fmde"]]
run = (terms != terms.shift()).any(axis=1).cumsum()
family = run[free | pays].to_numpy()

# a thousand sets of coins, one coin for each person-year
who = np.arange(n)  # then try: who = family
coins = rng.integers(0, 2, (1000, who.max() + 1), dtype=np.int8)
heads = coins[:, who].astype(np.float32)
k1 = heads.sum(1).astype(float)
k0 = n - k1
# average and variance of the visits, on each side of the coin
s1 = (heads @ y.astype(np.float32)).astype(float)
q1 = (heads @ (y**2).astype(np.float32)).astype(float)
m1, m0 = s1/k1, (y.sum() - s1)/k0
v1 = q1/k1 - m1**2
v0 = ((y**2).sum() - q1)/k0 - m0**2

effect = np.log(m1/m0)
bend = np.sqrt(1/(k1*m1) + 1/(k0*m0))
sandwich = np.sqrt(v1/(k1*m1**2) + v0/(k0*m0**2))

plt.figure(figsize=(6, 3.7))
bins = np.linspace(-9, 9, 37)
for se, name, line in ((bend, "bend", "C2"), (sandwich, "sandwich", "C1")):
    t = effect/se
    print(f"{name:9s} the coin 'matters' in {(abs(t) > 1.96).mean():.1%}; "
          f"spread of t {t.std():.2f}")
    plt.hist(t, bins, density=True, histtype="step", color=line, lw=1.6)
print(f"variance over mean: {y.var()/y.mean():.1f}, "
      f"its root {np.sqrt(y.var()/y.mean()):.2f}")
curve = np.linspace(-9, 9, 361)
plt.plot(curve, np.exp(-curve**2/2)/np.sqrt(2*np.pi), color="C3", lw=1)
plt.text(1.4, 0.3, "sandwich", color="C1")
plt.text(3.6, 0.12, "bend", color="C2")
plt.xlabel("t statistic of a coin")
plt.ylabel("share, per unit")
```

A t statistic should have a spread of 1. From the bend it has 2.7, the root of seven, because the variance is seven times the mean. So the coin "matters" in nearly half of the tries. With the sandwich it matters in 57 of 1,000. The promise is 50, and luck moves that count by about 7.

Now let `who = family`, so that a family shares one coin, as it shared one plan. The sandwich fails too: the coin "matters" in a third of the tries. A row is no longer a story of its own.

The [62 strikes](/lab/maximum-likelihood-numerical-econometrics/#mle-likelihood-guide) had the same trouble all along. They began in nine Junes, and strikes are shorter when industry does well [@kennan1985]. The bend gave their mean of 42.7 days an error of 5.4. The sandwich says 5.8 strike by strike, and 10.1 June by June. (Nine stories are few, so even that is rough.)

With a single yes-or-no column the sandwich is nothing new. It is the standard error of two averages that you knew before this course, written for their logs.

```python check
import numpy as np
from scipy.stats import norm
assert n == 9475
hit = (abs(effect/bend) > 1.96).mean()
assert 0.43 < hit < 0.50, hit
assert round(1000*(abs(effect/sandwich) > 1.96).mean()) == 57
assert round(np.sqrt(1000*0.05*0.95)) == 7
assert round((effect/bend).std(), 1) == 2.7
assert round(2*norm.sf(1.96/np.sqrt(y.var()/y.mean())), 2) == 0.46
# one coin for each family: the same two tests
coins = np.random.default_rng(1).integers(0, 2, (1000, family.max() + 1))
heads = coins[:, family].astype(np.float32)
k1 = heads.sum(1).astype(float)
s1 = (heads @ y.astype(np.float32)).astype(float)
q1 = (heads @ (y**2).astype(np.float32)).astype(float)
m1, m0 = s1/k1, (y.sum() - s1)/(n - k1)
v1, v0 = q1/k1 - m1**2, ((y**2).sum() - q1)/(n - k1) - m0**2
t = np.log(m1/m0)/np.sqrt(v1/(k1*m1**2) + v0/((n - k1)*m0**2))
assert 0.29 < (abs(t) > 1.96).mean() < 0.36, (abs(t) > 1.96).mean()
# the strikes: the bend, the sandwich by strike and by June
k = sm.datasets.strikes.load_pandas().data
days, june = k["duration"].to_numpy(float), k["iprod"].to_numpy()
miss = days - days.mean()
parts = [miss[june == g].sum() for g in np.unique(june)]
errors = days.mean()*62**0.5, (miss**2).sum()**0.5, np.square(parts).sum()**0.5
assert (len(days), len(parts)) == (62, 9)
assert [round(e/62, 1) for e in errors] == [5.4, 5.8, 10.1], errors
assert np.corrcoef(june, np.log(days))[0, 1] < -0.3
```

=== codechallenge | mle-inference-comparison-challenge | Build the sandwich
skills: mle.mle-robust-inference
minutes: 10
level: advanced

Now take all 20,190 person-years and five columns. They are a constant, free care, a physical limitation, the number of chronic diseases, and poor health by the person's own account. The Poisson top `beta` is given.

For a Poisson law the bend adds up $\mu_i x_ix_i'$ and the scatter adds up $(y_i-\mu_i)^2x_ix_i'$. Build both matrices as sums over the rows. Then put them together, and take two columns of standard errors.

```python starter
import numpy as np
import statsmodels.api as sm

d = sm.datasets.randhie.load_pandas().data
y = d["mdvis"].to_numpy(float)
names = ["constant", "free care", "limitation", "diseases", "poor health"]
free = (d["lncoins"] == 0) & (d["idp"] == 0)
X = np.column_stack([np.ones(len(y)), free, d["physlm"], d["disea"],
                     d["hlthp"]]).astype(float)
beta = sm.Poisson(y, X).fit(disp=0).params
mu = np.exp(X @ beta)

# two 5 by 5 matrices
bend = ...
scatter = ...
# the variance matrix of the estimates
sandwich = ...
# as if the law were true, and as it is
se_bend = ...
se_sandwich = ...
```

```python tests
model = sm.Poisson(y, X)
plain = model.fit(disp=0)
robust = model.fit(disp=0, cov_type="HC0")
assert np.shape(bend) == (5, 5), "the bend is a 5 by 5 matrix"
assert np.allclose(bend, -model.hessian(beta)), "bend: the sum of μ x x'"
e = y - mu
assert np.allclose(scatter, (X*e[:, None]).T @ (X*e[:, None])), \
    "scatter: the sum of (y - μ)² x x'"
assert np.allclose(se_bend, plain.bse), "se_bend: from bend⁻¹ alone"
assert np.allclose(sandwich, robust.cov_params()), "B⁻¹ S B⁻¹"
assert np.allclose(se_sandwich, robust.bse), "root of the diagonal"
print("              slope    bend  sandwich  ratio")
for row in zip(names, beta, se_bend, se_sandwich):
    print(f"{row[0]:12s}{row[1]:7.3f}{row[2]:8.4f}{row[3]:10.4f}"
          f"{row[3]/row[2]:7.1f}")
```

```python solution
import numpy as np
import statsmodels.api as sm

d = sm.datasets.randhie.load_pandas().data
y = d["mdvis"].to_numpy(float)
names = ["constant", "free care", "limitation", "diseases", "poor health"]
free = (d["lncoins"] == 0) & (d["idp"] == 0)
X = np.column_stack([np.ones(len(y)), free, d["physlm"], d["disea"],
                     d["hlthp"]]).astype(float)
beta = sm.Poisson(y, X).fit(disp=0).params
mu = np.exp(X @ beta)

bend = X.T @ (X*mu[:, None])
scatter = X.T @ (X*((y - mu)**2)[:, None])
bread = np.linalg.inv(bend)
sandwich = bread @ scatter @ bread
se_bend = np.sqrt(np.diag(bread))
se_sandwich = np.sqrt(np.diag(sandwich))
```

hint: `X*mu[:, None]` multiplies each row by its own mean. The bend is `X.T @ (X*mu[:, None])`.
hint: The scatter is the same sum with `(y - mu)**2` in the place of `mu`.
hint: `bread = np.linalg.inv(bend)`, then `bread @ scatter @ bread`, then the roots of the diagonals.
success: Each error grows by a factor of 2.6 to 3, and the factor differs from column to column. Clusters by family would widen each of them by another 1.6 to 1.9.

```python check
import numpy as np
import statsmodels.api as sm
d = sm.datasets.randhie.load_pandas().data
y = d["mdvis"].to_numpy(float)
assert len(y) == 20190
free = (d["lncoins"] == 0) & (d["idp"] == 0)
X = np.column_stack([np.ones(len(y)), free, d["physlm"], d["disea"],
                     d["hlthp"]]).astype(float)
mu = np.exp(X @ sm.Poisson(y, X).fit(disp=0).params)
terms = d[["lncoins", "idp", "lpi", "fmde"]]
family = (terms != terms.shift()).any(axis=1).cumsum().to_numpy() - 1
rows = X*(y - mu)[:, None]
homes = np.array([np.bincount(family, c) for c in rows.T]).T
bread = np.linalg.inv(X.T @ (X*mu[:, None]))
bend = np.sqrt(np.diag(bread))
row, home = (np.sqrt(np.diag(bread @ g.T @ g @ bread)) for g in (rows, homes))
assert 2.55 < (row/bend).min() and (row/bend).max() < 3.05, row/bend
assert 1.55 < (home/row).min() and (home/row).max() < 1.95, home/row
```

=== case | mle-inference-comparison-case | Three laws for one set of strikes
skills: mle.model-comparison
minutes: 9
level: advanced

An analyst fits three laws to the lengths of [62 strikes](/lab/maximum-likelihood-numerical-econometrics/#mle-likelihood-guide) and prints the highest point of each. "The normal law for the logs wins by 190 points," says the report.

| Law | Fitted to | Parameters | Log-likelihood |
|---|---|---|---|
| Exponential | days | 1 | −294.70 |
| Weibull | days | 2 | −294.34 |
| Normal | log of the days | 2 | −104.01 |

step: Does the third law win?
- [ ] Yes. A gap of 190 points is far beyond any bar. :: Measure the strikes in hours, and the first two fall by 197 points. The third stays.
- [x] Not on these numbers: the heights are in two units. :: Two are per day and the third is per unit of log. To speak about days, the third must pay $\sum\log y_i = 192.07$. That gives −296.08.
- [ ] No: the log of a length can never be normal. :: No law here is exactly true. The question is which one lies closer.
explain: A density is a height per unit of whatever it describes. When $z=\log y$, the density of $y$ is the density of $z$ divided by $y$, and the logs of those divisions add up to 192.07.

step: Weibull −294.34, lognormal −296.08, both for days. The 62 differences have a standard deviation of 0.231. What now?
- [ ] The Weibull law is closer, for its height is higher. :: Higher by 1.74 on these 62 strikes. Would it be on the next 62?
- [x] Nobody can tell: $z = 1.74/(\sqrt{62}\times 0.231) = 0.96$. :: The gap is one standard error wide. Neither law contains the other, so Vuong's ratio is the tool.
- [ ] Twice the gap is 3.48, just under 3.84, so it is a near miss. :: The $\chi^2$ bar is for a law inside another one. Here neither is.
explain: The gap is a sum of 62 differences, and a sum has a standard error. More strikes might tell the two laws apart. These cannot.

step: The exponential law is the Weibull law with shape 1. Twice the gap is 0.72. What do you write?
- [ ] "The chance that a strike ends is the same every day." :: The data allow that. They also allow shapes from 0.75 to 1.11.
- [ ] "The Weibull law is better, because it has the higher top." :: A law that contains another is never lower. That is arithmetic, not evidence.
- [x] "A constant chance of ending fits; the shape lies between 0.75 and 1.11." :: The bar is 3.84. The range says how much the test could have missed.
explain: A test that does not reject leaves a range of answers, and the range belongs in the sentence. The one here comes from the profile of [module 3](/lab/maximum-likelihood-numerical-econometrics/#mle-identification-challenge).

```python check
import numpy as np
import statsmodels.api as sm
from scipy.stats import norm
y = sm.datasets.strikes.load_pandas().data["duration"].to_numpy(float)
n, l = len(y), np.log(y)
exponential = -np.log(y.mean()) - y/y.mean()
def law(k):
    s = (y**k).mean()**(1/k)
    return np.log(k/s) + (k - 1)*np.log(y/s) - (y/s)**k
shapes = np.linspace(0.5, 1.5, 2001)
top = max(shapes, key=lambda k: law(k).sum())
weibull = law(top)
of_logs = norm.logpdf(l, l.mean(), l.std())
lognormal = of_logs - l
assert round(exponential.sum(), 2) == -294.70
assert round(weibull.sum(), 2) == -294.34
assert round(of_logs.sum(), 2) == -104.01 and round(l.sum(), 2) == 192.07
assert round(lognormal.sum(), 2) == -296.08 and round(n*np.log(24)) == 197
gap = weibull - lognormal
assert round(gap.sum(), 2) == 1.74 and round(gap.std(), 3) == 0.231
assert round(gap.sum()/(np.sqrt(n)*gap.std()), 2) == 0.96
assert round(2*(weibull.sum() - exponential.sum()), 2) == 0.72
inside = [k for k in shapes if law(k).sum() > weibull.sum() - 1.92]
assert (round(inside[0], 2), round(inside[-1], 2)) == (0.75, 1.11)
```

=== match | mle-inference-comparison-match | Which tool for which question?
skills: mle.model-comparison
minutes: 6
level: advanced

Match each question to the tool that answers it.

Does a column matter, when the whole law is right? => Twice the gap of the heights, against $\chi^2$
Does a column matter, when only the average is right? => A Wald test with the sandwich
Which law is closer, when neither contains the other? => The gap over its own standard error
Is the law itself believable? => The bend against the scatter of the slopes
Which law will describe the next sample better? => AIC, or cross-validation
By what factor does an average change, when there are zeros? => A Poisson regression, whatever the law of the data

=== quiz | mle-inference-comparison-checkpoint | Patents and two errors
variant: mle-inference-comparison-checkpoint-v1
skills: mle.mle-robust-inference, mle.model-comparison
minutes: 5
level: advanced

A Poisson regression of a firm's patents on the log of its research budget gives a slope of 0.60. The standard error from the bend is 0.02. The sandwich says 0.09. What follows?

- [ ] The slope is wrong, as any estimate from a wrong law must be. :: The slope needs only the average to be right. The gap says nothing against that.
- [ ] The slope is right, now that the sandwich has repaired the model. :: The sandwich repairs the error bar and leaves the estimate where it was.
- [x] The law is false, and the slope may still be right. :: It stands for the average, if the form of the average is right. Patents scatter far more than their mean. The range is 0.42 to 0.78.
- [ ] Report 0.02: the smaller error uses more information. :: It uses a belief: that the variance equals the mean. The data deny it.

hint: Ask of each error what it takes for granted about the variance.
explain: Two errors that differ by a factor of 4.5 are an alarm about the law. Check the form of the average next: plot the residuals against the budget, or add its square. Do not predict from this law how many firms have no patent.

```python check
assert round(0.60 - 1.96*0.09, 2) == 0.42 and round(0.60 + 1.96*0.09, 2) == 0.78
assert 0.09/0.02 == 4.5
```
