---
course: foundations
module: sampling
title: 2 · Samples, and what they settle on
summary: The luck of the draw shrinks with every answer. What the answers share, and who is missing, does not.
---

=== read | foundations-sampling-guide | Why two honest polls disagree
skills: foundations.expectation-variance, foundations.law-large-numbers
minutes: 12
level: core
figure: foundations/averages

On the same day two institutes ask 1,000 people each whether the city should build a tram. One finds 52 % for it, the other 48 %. Which of them has made a mistake?

Perhaps neither. Say that the city is split down the middle, and that both drew their people at random. Then the two polls lie at least 4 points apart in 8 pairs out of 100. Nobody did anything wrong. It is the luck of the draw.

Luck has a size, and you can compute it before anybody is asked.

## What luck costs

::: statement The spread of an average
Let $x_1, \dots, x_n$ have the same mean $\mu$ and the same finite variance $\sigma^2$. Let $\bar\rho$ be the average correlation between two different ones of them. Then $\E[\bar x] = \mu$ and

$$ {#eq:mean}
\Var(\bar x) = \frac{\sigma^2}{n}\,\big[\,1 + (n-1)\,\bar\rho\,\big].
$$

If they are uncorrelated, the bracket is 1. The standard deviation of $\bar x$ is then $\sigma/\sqrt n$. It is called the **standard error**.
:::

::: proof Count the pairs
Use the rule for sums from module 1 again and again. The variance of $x_1 + \dots + x_n$ is the sum of all variances and all covariances. There are $n$ variances, each $\sigma^2$. There are $n(n-1)$ ordered pairs, and their covariance is $\bar\rho\,\sigma^2$ on average. The average $\bar x$ is the sum divided by $n$, so its variance is this total divided by $n^2$.
:::

An answer of yes or no, half and half, has $\sigma = 0.5$. So a poll of 1,000 has a standard error of 1.6 points, and the difference of two such polls has 2.2. To halve that, ask four times as many people.

::: example A correlation that nobody can see
Suppose that any two answers have a correlation of 0.01. All were given on the day of a scandal, say, or to the same friendly voice. No picture would show it.

For 1,000 answers the bracket is 11, so they are worth 91 independent ones. A million answers are worth 100. So are a billion. (In surveys the bracket is called the *design effect*, and the 91 are the *effective sample size*.)
:::

Chance averages out. What people share does not.

## When nobody is drawn

So far somebody drew the sample. On the internet nobody draws. People click, or they do not.

Take a country of 200 million adults that is split down the middle. A website asks them all. Of those who would say yes, 10 in 1,000 answer. Of those who would say no, it is 11 in 1,000. In the end the site holds 2.1 million answers, and 47.6 % of them are yes.

How many people drawn at random do as well as these two million? Guess before you read on.

It is 441, and the reason is an identity.

::: statement Where the error of any sample comes from
A population of $N$ people has values $x_1, \dots, x_N$ with mean $\mu$ and standard deviation $\sigma > 0$. Let $R_i = 1$ if person $i$ is in the sample and $R_i = 0$ if not. Let $n$ people be in it, at least one and not all. Let $\rho$ be the correlation of $R_i$ and $x_i$ across the whole population. Then the average $\bar x$ of the sample obeys

$$ {#eq:meng}
\bar x - \mu \;=\; \rho \cdot \sqrt{\frac{N-n}{n}} \cdot \sigma .
$$
:::

There is no probability in this line. It holds for every sample that was ever taken. Meng, who built a theory on it, reads it as quality times quantity times difficulty [@meng2018].

::: proof Three lines
Across the population $R$ has the mean $f = n/N$ and the standard deviation $\sqrt{f(1-f)}$. Its covariance with $x$ is

$$
\frac1N \sum_{i=1}^N R_i x_i - f\mu = f\,(\bar x - \mu).
$$

It is also the correlation times the two standard deviations, $\rho\,\sqrt{f(1-f)}\;\sigma$. Set the two equal, divide by $f$, and use $(1-f)/f = (N-n)/n$.
:::

When a computer draws the names, $\rho$ is an accident, about $1/\sqrt N$ in size. Then $N$ cancels, and for a small part of the country $\sigma/\sqrt n$ is left. That is what drawing at random buys: a correlation that shrinks as the country grows. When people choose for themselves, $\rho$ is what they make it.

::: example Two million clicks
In the country above $\rho$ is −0.005, and the average misses by 2.4 points. The formula $\sigma/\sqrt n$ knows nothing of this and prints 0.03 points. People drawn at random have a standard error of 2.4 points when there are 441 of them.

Meng estimates the same −0.005 for the support of Donald Trump in survey data of 2016. With it, the answers of 1 % of all Americans who may vote, 2.3 million people, are as good as those of about 400 drawn at random [@meng2018].
:::

::: pitfall The standard error does not know who is missing
It prices the luck of the draw and nothing else. With every new million it shrinks. The miss stays, and the interval closes around the wrong number.
:::

::: practice Before you trust an average
1. Ask who could have been in the sample, and what kept the others out. The file cannot tell you, because they are not in it.
2. Ask what two observations share: a school, a street, a day, an interviewer.
3. If they share something, count the groups and not the rows. The challenge of this module does it for an average. [Ordinary Least Squares](/lab/ordinary-least-squares/#ols-robust-clusters) does it for a regression.
4. Spend the next euro on who answers, not on how many.
:::

::: aside 1936: the wrong winner
The poll of the Literary Digest for the American election of 1936 was wildly wrong. Half a century later Squire went back to a Gallup survey of 1937 that had asked people whether they took part in it. The list of those who were asked was biased, and so was the decision to answer. Together they made the error. Had everybody who was asked also answered, the magazine would at least have named the right winner [@squire1988].
:::

```python check
import numpy as np
from scipy.stats import binom
assert abs(2*binom.sf(1039, 2000, .5) - .08) < .004
se = .5/1000**.5
assert abs(se - .016) < .0003 and abs(se*2**.5 - .022) < .0005
assert abs(1 + 999*.01 - 11) < .02 and abs(1000/(1 + 999*.01) - 91) < .05
for n in (1e6, 1e9): assert abs(n/(1 + (n - 1)*.01) - 100) < .02
N, yes, no = 200e6, .010, .011
f = (yes + no)/2; n = f*N; p = yes/(yes + no); miss = p - .5
rho = miss/(((1 - f)/f)**.5*.5)
assert abs(n - 2.1e6) < 1 and abs(p - .476) < .0005 and abs(miss + .024) < .0003
assert abs(rho + .005) < .0001 and abs(.25/miss**2 - 441) < .5
assert abs(.5/n**.5*100 - .03) < .005 and abs(.5/441**.5 - .024) < .0003
# the identity, on any numbers and any sample
rng = np.random.default_rng(1)
x = rng.exponential(1, 5000); R = rng.random(5000) < .02 + .03*(x > 1)
f = R.mean()
assert np.isclose(x[R].mean() - x.mean(), np.corrcoef(R, x)[0, 1]*((1 - f)/f)**.5*x.std())
# a random draw: the size of rho is about one over the root of N
r = [np.corrcoef(rng.permutation(5000) < 100, x)[0, 1] for _ in range(2000)]
assert abs(np.std(r)*5000**.5 - 1) < .06
```

=== interactive | foundations-sampling-lab | Two million clicks against four hundred calls
skills: foundations.expectation-variance
minutes: 6
level: core
param: web | Answers on the website, in thousands | 10 to 2000 by 10 | 2000
param: more | How much more often those who say no answer, in % | 0 to 20 by 1 | 10
param: calls | People called at random | 50 to 2000 by 50 | 400

The country is split 50 to 50. A website takes the answers of whoever likes to give one. An institute calls people drawn from the register. Each poll is held 4,000 times, so that you see all of its results and not one.

Which poll would you rather have? Decide before you run it. Then make the two sides more alike: a difference of 5 %, of 1 %, of 0. Guess each time how many calls the clicks are worth.

```python
import numpy as np
import matplotlib.pyplot as plt

web, more, calls = {{web}}*1000, {{more}}/100, {{calls}}
rng = np.random.default_rng(1)

# share of yes among those who click: 1 to (1 + more)
clicked = rng.binomial(web, 1/(2 + more), 4000)/web*100
called = rng.binomial(calls, .5, 4000)/calls*100

plt.figure(figsize=(6, 3.7))
for x, n, name, color in [(called, calls, "called at random", "C0"),
                          (clicked, web, "clicked", "C1")]:
    # a share moves in steps of one answer: blur it by one step
    height, edge = np.histogram(x + rng.uniform(-50, 50, 4000)/n, 30)
    plt.stairs(height/height.max(), edge, fill=True, color=color,
               alpha=.75, label=name)
plt.axvline(50, color="C3", ls="--", label="the truth")
plt.legend()
plt.xlim(41, 59)
plt.ylim(0, 1.08)
plt.yticks([])
plt.xlabel("share of yes that a poll finds, in %")

def miss(x):
    return np.sqrt(np.mean((x - 50)**2))

print(f"typical miss of the clicks: {miss(clicked):.2f} points")
print(f"typical miss of the calls:  {miss(called):.2f} points")
worth = 50**2/miss(clicked)**2
print(f"the clicks are worth {worth:,.0f} people called at random")
```

The calls scatter around the truth. The clicks hardly scatter at all, and they stand in the wrong place. More of them make the line thinner and leave it where it is.

At a difference of 10 % the two million are worth about 440 calls. At 5 % they are worth 1,700, at 1 % about 40,000, and at 0 all of the two million. Nobody who holds the file can say which of these cases it is.

```python check
def worth_of(more, web=2_000_000):
    c = np.random.default_rng(1).binomial(web, 1/(2 + more), 4000)/web*100
    return 2500/np.mean((c - 50)**2)
assert abs(worth_of(.10) - 440) < 3 and abs(worth_of(.05) - 1700) < 30
assert abs(worth_of(.01) - 40000) < 700 and abs(worth_of(0)/2e6 - 1) < .07
```

=== code | foundations-sampling-worked | How much news is in fifty years?
skills: foundations.expectation-variance
minutes: 10
level: core

From 1959 to 2009 the American economy grew by 3.1 % a year, and prices rose by 4.0 %. How well do 202 quarters pin down these two averages?

Neighbouring quarters are alike, so the bracket in the variance of an average matters. In a series of $n$ quarters, $n - k$ pairs lie $k$ quarters apart. Let all of them have the same correlation $\rho_k$. Then the bracket is

$$
1 + 2\sum_{k} \Big(1 - \frac kn\Big)\rho_k .
$$

The code adds up the pairs that lie at most two years apart. Guess first: how many *independent* quarters would tell you as much as these 202?

```python
import numpy as np
import matplotlib.pyplot as plt
import statsmodels.api as sm

d = sm.datasets.macrodata.load_pandas().data

def memory(x, lags):
    """Correlation of a quarter with the one k quarters earlier."""
    e = x - x.mean()
    return np.array([e[k:] @ e[:-k]
                     for k in range(1, lags + 1)])/(e @ e)

plt.figure(figsize=(6, 3.7))
back = np.arange(1, 9)
for name, column, color in [("growth", "realgdp", "C0"),
                            ("inflation", "cpi", "C1")]:
    # in % a year
    x = 400*np.diff(np.log(d[column].to_numpy()))
    n, rho = len(x), memory(x, 8)
    usual = x.std(ddof=1)/np.sqrt(n)
    bracket = 1 + 2*np.sum((1 - back/n)*rho)
    print(f"{name}: {x.mean():.1f} % a year")
    print(f"   standard error, as if independent {usual:.2f}")
    print(f"   standard error, with its memory   "
          f"{usual*np.sqrt(bracket):.2f}")
    print(f"   {n} quarters are worth {n/bracket:.0f}")
    plt.plot(back, rho, "o-", color=color)
    plt.text(3.2, rho[2] + .06, name, color=color)
plt.axhline(0, color="C3", ls=":")
plt.ylim(-.15, .8)
plt.xlabel("quarters apart")
plt.ylabel("correlation")
```

Growth forgets within a year. Its 202 quarters are worth about half as many, and the error is 0.35 where the usual formula prints 0.25. (Redrawing blocks of neighbours gives the same answer: see [Keep the neighbours together](/lab/statistical-foundations-simulation-asymptotics/#foundations-simulation-bootstrap-challenge).)

Inflation does not forget. Quarters that lie two years apart are still alike. Fifty years hold as much news about its average as 23 independent quarters, and even that is generous. Add the pairs up to four years apart, and 16 are left.

A long series need not be a large sample. How far back to add is a question of its own, and it moves the answer. Stop after one year, and growth is worth 84 quarters. Go on to four, and it is worth 138. See [A year that is counted four times](/lab/ordinary-least-squares/#ols-robust-memory). A series that never forgets has no average to settle on: see [unit roots](/lab/cointegration-vecm-state-space/#coint-unit-roots-guide).

```python check
def worth_at(column, lags):
    x = 400*np.diff(np.log(d[column].to_numpy())); n = len(x)
    k = np.arange(1, lags + 1)
    b = 1 + 2*np.sum((1 - k/n)*memory(x, lags))
    return n/b, x.std(ddof=1)/n**.5, x.std(ddof=1)/n**.5*b**.5, x.mean()
w, u, h, m = worth_at("realgdp", 8)
assert abs(w/202 - .5) < .03 and abs(u - .25) < .005 and abs(h - .35) < .005 and abs(m - 3.1) < .05
w, u, h, m = worth_at("cpi", 8)
assert abs(w - 23) < .5 and abs(m - 4.0) < .05 and abs(worth_at("cpi", 16)[0] - 16) < .5
assert abs(worth_at("realgdp", 4)[0] - 84) < .5 and abs(worth_at("realgdp", 16)[0] - 138) < .5
x = 400*np.diff(np.log(d["cpi"].to_numpy()))
assert len(x) == 202 and memory(x, 8)[7] > .3 and d["year"].iloc[0] == 1959 and d["year"].iloc[-1] == 2009
```

=== codechallenge | foundations-sampling-challenge | How many pupils is a school worth?
skills: foundations.expectation-variance
minutes: 11
level: core

A ministry tests 1,000 pupils: 25 in each of 40 schools. Pupils of one school share teachers, streets and the noise of the same morning, so their scores are alike. (The scores are simulated.)

Compute `usual`, the standard error of the mean score as if the 1,000 pupils were independent. Then compute `honest`, the standard error that treats each school as one observation, its average. Finally `worth`: how many independent pupils, with the spread of these 1,000, would give the standard error `honest`?

```python starter
import numpy as np

rng = np.random.default_rng(1)
school = rng.normal(0, 40, (40, 1))
score = 500 + school + rng.normal(0, 92, (40, 25))

usual = ...
honest = ...
worth = ...
print(usual, honest, worth)
```

```python tests
s = score.std(ddof=1)
assert np.shape(usual) == (), "usual: one number for the whole sample"
assert abs(usual/(s/1000**.5) - 1) < .002, "usual: spread over a root"
each = score.mean(axis=1)
h = each.std(ddof=1)/40**.5
assert abs(honest/h - 1) < .002, "honest: 40 averages, a sample of 40"
assert abs(worth/(s/h)**2 - 1) < .005, "worth: solve s/sqrt(m) = honest"
print(f"Mean score {score.mean():.0f}: "
      f"not ± {1.96*usual:.0f}, but ± {1.96*honest:.0f}.")
print(f"The 1,000 pupils are worth {worth:.0f}.")
```

```python solution
import numpy as np

rng = np.random.default_rng(1)
school = rng.normal(0, 40, (40, 1))
score = 500 + school + rng.normal(0, 92, (40, 25))

usual = score.std(ddof=1)/np.sqrt(1000)
each = score.mean(axis=1)
honest = each.std(ddof=1)/np.sqrt(40)
worth = (score.std(ddof=1)/honest)**2
print(usual, honest, worth)
```

hint: `score.std(ddof=1)` is the spread of all 1,000 scores. Divide by the root of 1,000.
hint: `score.mean(axis=1)` holds 40 averages. The schools are independent, so treat these as your sample.
hint: With $m$ independent pupils the error is $s/\sqrt m$. Set it equal to `honest` and solve for $m$.
success: The thousand pupils are worth about two hundred, and one more school tells you more than a hundred more pupils in the old ones.

```python check
r = 40**2/(40**2 + 92**2)
size = lambda schools, m: schools*m/(1 + (m - 1)*r)
assert abs(size(40, 25) - 200) < 10 and size(41, 25) - size(40, 25) > size(40, 27.5) - size(40, 25)
rng = np.random.default_rng(1)
school = rng.normal(0, 40, (40, 1)); score = 500 + school + rng.normal(0, 92, (40, 25))
h = score.mean(axis=1).std(ddof=1)/40**.5
assert abs((score.std(ddof=1)/h)**2 - 194) < 1
```

=== case | foundations-sampling-case | A quarter of a million answers a week
skills: foundations.law-large-numbers
minutes: 7
level: core

It is May 2021. You plan the last months of a vaccination campaign in the United States and must know how many adults have had a first dose. The official count will be corrected only later. Three surveys ask people directly [@bradley2021].

| Survey | Answers | Margin, if drawn at random |
|---|---|---|
| Delphi–Facebook | about 250,000 a week | ± 0.2 points |
| Census Household Pulse | about 75,000 in two weeks | ± 0.4 points |
| Axios–Ipsos, a small panel, chosen with care | about 1,000 a week | ± 3.1 points |

The two large ones report far more vaccinated people than the small one.

step: Which survey do you plan with?
- [ ] The largest: it has the smallest margin of error. :: The margin prices the luck of a draw. Here people decided for themselves whether to answer.
- [ ] The average of the three, weighted by the number of their answers. :: The largest gets almost nine tenths of the weight. You have the first answer again.
- [x] The small panel, and you live with its 3 points. :: Its error is the luck of the draw, which is known. The error of the other two has no margin.
explain: In May 2021 the largest survey was 17 points too high and the second 14, measured against the corrected count. The panel of 1,000 was reliable, and so was its margin [@bradley2021].

step: The largest survey missed by 17 points. How many people drawn at random typically miss by that much?
- [x] About ten. :: The standard error of a share is at most $0.5/\sqrt n$. For ten people that is 16 points.
- [ ] About a hundred. :: They typically miss by 5 points.
- [ ] About a thousand. :: They miss by 1.6 points, a tenth of the 17.
explain: The authors say the same of their 250,000 answers: no more accurate than a random sample of ten.

step: Its operator offers to double the answers next week. What do you get?
- [x] The same 17 points, and a narrower margin around them. :: The variance is halved. If the same kind of people answer, the average settles faster on the same wrong number.
- [ ] An error smaller by 30 %: the root of 2 is 1.4. :: That holds for the luck of the draw, which was 0.1 of the 17 points.
- [ ] A larger error, because the bias adds up with every answer. :: An average divides by the number of answers. Its bias stays what it is.
explain: The law of large numbers keeps its word. The average settles on the mean of those who answer.

```python check
m = lambda n: 1.96*50/n**.5
assert abs(m(250000) - .2) < .005 and abs(m(75000) - .4) < .05 and abs(m(1000) - 3.1) < .01
assert abs(250/(250 + 37.5 + 1) - .87) < .01
assert abs(50/10**.5 - 16) < .2 and 50/100**.5 == 5 and abs(50/1000**.5 - 1.6) < .02
assert abs(50/250000**.5 - .1) < 1e-9 and abs(1 - 2**-.5 - .3) < .01
```

=== match | foundations-sampling-match | What does this average settle on?
skills: foundations.law-large-numbers
minutes: 5
level: core

With more and more observations, each of these six averages settles. The law of large numbers promises that much. The question is on what.

1,000 people drawn from the population register => The average of the whole population
Everyone who follows a link and answers => The average of those who like to answer
The profits of all firms that exist today, ten years back => The average of the survivors
The illnesses of all patients who are in the hospital tonight => An average in which long stays count more
One person, asked the same thing on a thousand mornings => The average of one person
A thousand people, all asked on the day of a scandal => The mood of that one day
