---
course: bayes
module: bayes-belief
title: 1 · Belief meets data
summary: A prior is data you did not collect. What it is worth, how wrong it may be, and what an interval promises.
---

=== read | bayes-belief-idea | Five hundred loans and not one default
skills: bayes.updating
minutes: 9
level: core
figure: bayes/loans

A bank lends to 500 firms of its best grade. A year later not one of them has failed. Tomorrow it lends to the 501st. What is the chance that this firm fails?

Count and divide: 0 out of 500 is zero. The usual standard error of a share $\hat p$, $\sqrt{\hat p(1-\hat p)/n}$, is zero as well. So the textbook reports no risk, and no doubt about it. Nobody who lends money believes that.

They are right not to. They know something that is not in the table: firms of this grade do fail, now and then. A credit officer who has seen many such books puts it like this. "About one in 200. More than three in 200 would astonish me."

Can that sentence enter the calculation? It can, and it has a size. It is worth 400 loans, two of which failed.

| | Loans | Failures | Chance that the next one fails |
|---|---|---|---|
| The data alone | 500 | 0 | 0 |
| The officer alone | 400 | 2 | 1 in 200 |
| Both together | 900 | 2 | 1 in 450 |

One in 450 is 0.22 %. That is less than the officer feared and more than the data showed.

## A probability for something that happens once

The courses before this one used probability for things that repeat: samples, shocks, throws of a die. The failure rate of this grade does not repeat. It is one number, and you do not know it.

Let probability describe that as well. Draw a curve over the possible rates, high where you would bet and low where you would not. This is your **prior**, what you believe before these data. The data then reshape it. The result is the **posterior**, what to believe now.

::: statement Bayes' rule, and a case where it is only counting
Let $\theta$ be unknown, with density $p(\theta)$ before the data. Let $p(y \mid \theta)$ be the probability of the data $y$ if $\theta$ is the truth: the likelihood. Once $y$ has been seen, $\theta$ has the density

$$ {#eq:bayes}
p(\theta \mid y) = \frac{p(y \mid \theta)\,p(\theta)}{\int p(y \mid t)\,p(t)\,dt}.
$$

Now let $\theta$ be a failure rate with a Beta prior: a density proportional to $\theta^{a-1}(1-\theta)^{b-1}$, with $a, b > 0$. Let $k$ of $n$ loans fail, independently given $\theta$. Then the posterior is again a Beta, with $a + k$ and $b + n - k$, and the next loan fails with chance

$$ {#eq:next}
\frac{a + k}{a + b + n}.
$$
:::

So a Beta prior is a pile of loans you never made: $a + b$ of them, of which $a$ failed. The officer's sentence is $a = 2$ and $b = 398$. That curve is centred on 0.5 %, and it gives a rate above 1.5 % a chance of 1.7 %. This is what "would astonish me" means in numbers.

The integral below the line does one job: it makes the area under the posterior equal to one. What matters is the product above it. When prior and posterior have the same shape, as here, the prior is called **conjugate**. That is a convenience and not a principle, and [module 3](/lab/bayesian-econometrics/#bayes-sampling-walk) does without it.

::: proof Multiply, and recognise the shape
The first formula is the definition of a conditional density, used twice. The joint density of $\theta$ and $y$ is $p(y\mid\theta)\,p(\theta)$. Divide it by the density of $y$ alone, which is the integral, and you have the density of $\theta$ given $y$.

For the loans, $k$ failures in a given order have probability $\theta^k(1-\theta)^{n-k}$. Multiply by the prior:

$$
\begin{aligned}
&\theta^{k}(1-\theta)^{n-k}\cdot\theta^{a-1}(1-\theta)^{b-1} \\
&\quad = \theta^{a+k-1}(1-\theta)^{b+n-k-1}.
\end{aligned}
$$

Only one density has this shape, because its area must be one: the Beta with $a+k$ and $b+n-k$.

If $\theta$ were known, the next loan would fail with chance $\theta$. It is not known, so average $\theta$ over the posterior. The area under $\theta^{A-1}(1-\theta)^{B-1}$ is $\Gamma(A)\Gamma(B)/\Gamma(A+B)$. One more factor $\theta$ replaces $A$ by $A+1$. Since $\Gamma(x+1) = x\,\Gamma(x)$, the ratio of the two areas, which is the mean, is $A/(A+B)$. Put in $A = a+k$ and $B = b+n-k$.
:::

::: pitfall The belief that cannot learn
Suppose the officer had said "never above 1 %", and had meant it: no chance at all for a higher rate. Now let 50 of the 500 firms fail. The posterior piles up just below 1 %. It cannot go to 10 %, where the data are, because zero times anything is zero.

Leave a little belief wherever the truth could be. The data can shrink it if they do not need it. They can never bring it back.
:::

::: practice Ask before you show
- Ask for the opinion before the data are on the table. The same loans must not be counted twice.
- Ask about things that people have seen. "Of a thousand such firms, how many fail in a year, and which number would astonish you?"
- Turn the answers into $a$ and $b$. Print what they are worth beside the sample size: 400 against 500.
- Ask whether the cases are separate. Five hundred loans of one good year share that year, and count for fewer.
- Show the result under a second prior, one that a sceptic would hold.
:::

Kiefer took this road in 2009 for loans that almost never default. No processing of the data can make up for data that do not exist, he argues, so an expert's opinion enters formally [@kiefer2009].

```python check
import numpy as np
from scipy.stats import beta
assert np.isclose(2/900, 1/450) and round(100*2/900, 2) == 0.22
assert np.isclose(beta.mean(2, 398), 0.005)
assert round(100*beta.sf(0.015, 2, 398), 1) == 1.7
assert np.isclose(beta.mean(2, 898), 2/900)
# a prior that rules out everything above 1 %, and 50 failures in 500
t = np.linspace(1e-6, 0.01, 200000)
f = np.exp(50*np.log(t/0.01) + 450*np.log((1 - t)/0.99))
assert 0.0095 < (t*f).sum()/f.sum() < 0.01
```

=== interactive | bayes-belief-dial | How many loans is an opinion worth?
skills: bayes.updating
minutes: 6
level: core
param: k | Loans that failed | 0 to 20 by 1 | 0
param: n | Loans made | 50 to 2000 by 50 | 500
param: guess | The officer's guess, % | 0.1 to 3 by 0.1 | 0.5
param: worth | Loans the guess is worth | 10 to 2000 by 10 | 400

Three curves over the possible failure rates: what the officer believes, what the loans say by themselves, and both together.

Raise the worth of the guess to 2,000 loans and see who wins. Set it back to 400. Then let loans fail, one at a time. How many failures does it take before you fear more than the officer did?

```python
import numpy as np
import matplotlib.pyplot as plt
from scipy.stats import beta

n, k, worth = int({{n}}), int({{k}}), {{worth}}
# imagined loans: a of them failed, b were repaid
a = {{guess}}/100*worth
b = worth - a

top = min(max(0.015, 2.5*(k + 1)/n, 0.025*{{guess}}), 0.999)
x = np.linspace(top/3000, top, 1500)
officer = beta.pdf(x, a, b)
# the likelihood, scaled to an area of one
loans = beta.pdf(x, k + 1, n - k + 1)
both = beta.pdf(x, a + k, b + n - k)

plt.figure(figsize=(6, 3.7))
plt.plot(100*x, officer, color="C3", ls="--", label="officer")
plt.plot(100*x, loans, color="C0", label="loans")
plt.fill_between(100*x, both, color="C1", alpha=0.3)
plt.plot(100*x, both, color="C1", label="both")
high = x > top/15
plt.ylim(0, 1.25*max(both[high].max(), loans[high].max()))
plt.xlim(0, 100*top)
plt.yticks([])
plt.xlabel("failure rate, %")
plt.legend()

now = (a + k)/(worth + n)
print(f"the loans alone:    {k/n:.2%}")
print(f"the officer alone:  {a/worth:.2%}")
print(f"both together:      {now:.2%}, one in {1/now:.0f}")
print(f"weight of the loans {n/(n + worth):.0%}")
```

The answer always lies between the two, and the weight of the loans is $n/(n + a + b)$. At the third failure you pass the officer's half per cent.

Now take the failures back to zero and make 2,000 loans. They hold 83 % of the weight, and the answer falls to one in 1,200. Yet both failures in it are the officer's. Until a real loan fails, all you know about failing is what you were told.

```python check
chance = lambda k: (2 + k)/900
assert chance(2) < 0.005 < chance(3)
assert round(2000/2400, 2) == 0.83 and np.isclose(2/2400, 1/1200)
```

=== read | bayes-belief-compromise | How wrong may a guess be?
skills: bayes.updating
minutes: 10
level: core
figure: bayes/focus

It is the spring of 1969. Ten years of data say that American output grows by 1.12 % a quarter, with a standard error of 0.14. Before anybody looked, you had guessed 0.5, give or take 0.3. What should you believe now?

And there is the question that every student asks at this point. What if the guess is wrong?

Both have an exact answer when the estimate and the guess are bell curves. Write **precision** for one over a variance. Then precisions add, and the new centre is an average in which each side counts by its precision.

::: statement The compromise, and when it pays
Let the estimate be normal around the truth, $\hat\theta \sim \N(\theta, \se^2)$, with a known standard error. Let the prior be $\N(\mu_0, \sigma_0^2)$. Then the posterior is normal, with centre and spread

$$ {#eq:meet}
\begin{aligned}
\mu_1 &= w\,\hat\theta + (1-w)\,\mu_0, \qquad w = \frac{\sigma_0^2}{\sigma_0^2 + \se^2}, \\
\frac{1}{\sigma_1^2} &= \frac{1}{\se^2} + \frac{1}{\sigma_0^2}.
\end{aligned}
$$

Now fix the truth $\theta$ and think of many samples. The centre $\mu_1$ has a smaller expected squared error than $\hat\theta$ exactly when

$$ {#eq:pays}
(\theta - \mu_0)^2 \;<\; \se^2 + 2\sigma_0^2 .
$$
:::

Here $w$ is 0.82. You should now believe 1.01, give or take 0.13.

Read [eq:pays] slowly, because it answers the student. The guess may miss, and still it helps, as long as it misses by less than the root of $\se^2 + 2\sigma_0^2$. The first term alone gives a rule for the road. **A guess that is off by less than your standard error always helps, however sure you were of it.** The second term rewards honesty: the more doubt you admit, the more wrong you may be.

| Doubt you admitted | Guess exactly right | Off by 1 standard error | Off by 2 | Off by 3 |
|---|---|---|---|---|
| $\sigma_0$ is half of $\se$ | 0.04 | 0.68 | 2.60 | 5.80 |
| $\sigma_0$ equals $\se$ | 0.25 | 0.50 | 1.25 | 2.50 |
| $\sigma_0$ is twice $\se$ | 0.64 | 0.68 | 0.80 | 1.00 |

The numbers are expected squared errors, measured in $\se^2$, so the data alone would score 1. A proud guess can win nearly everything and lose nearly six times the stake. A modest one wins less, and it has to be off by three standard errors before it costs anything.

::: proof Complete the square, then count bias and variance
**The posterior.** The product of prior and likelihood is the exponential of

$$
-\frac{(\hat\theta-\theta)^2}{2\se^2} - \frac{(\theta-\mu_0)^2}{2\sigma_0^2}.
$$

This is a quadratic in $\theta$. The coefficient of $-\theta^2/2$ is $1/\se^2 + 1/\sigma_0^2$, which is therefore the precision. The coefficient of $\theta$ is $\hat\theta/\se^2 + \mu_0/\sigma_0^2$. The centre is the second over the first. Multiply both by $\se^2\sigma_0^2$ and divide by $\sigma_0^2+\se^2$: this is $w\hat\theta + (1-w)\mu_0$.

**The error.** For a fixed truth, $\mu_1 - \theta = w(\hat\theta-\theta) - (1-w)(\theta - \mu_0)$. The first part has mean zero and variance $w^2\se^2$. The second does not vary. The expected squared error is

$$
w^2\se^2 + (1-w)^2(\theta-\mu_0)^2 .
$$

It is below $\se^2$ when $(1-w)^2(\theta-\mu_0)^2 < (1-w)(1+w)\,\se^2$, that is when $(\theta-\mu_0)^2 < \se^2(1+w)/(1-w)$. Here $1-w = \se^2/(\sigma_0^2+\se^2)$ and $1+w = (2\sigma_0^2+\se^2)/(\sigma_0^2+\se^2)$. Their ratio, times $\se^2$, is $\se^2 + 2\sigma_0^2$.
:::

## An opinion, counted in observations

If one observation strays by $\sigma$, then $\se^2 = \sigma^2/n$. Write the prior in the same coin: $\sigma_0^2 = \sigma^2/n_0$. Then $w = n/(n + n_0)$. A quarter of growth strays by 0.88, so your 0.3 is worth $n_0 = (0.88/0.3)^2 = 8.6$ quarters. The ninth quarter of news outweighs it.

This takes the quarters as independent. In fact good ones tend to follow good ones, with a correlation of 0.3. So each is worth only about half of an independent one, and the standard error of 0.14 is too small as well. [Module 3](/lab/bayesian-econometrics/#bayes-sampling-walk) shows how to count that.

::: pitfall The compromise that nobody believes
The data say 5, the prior says 0, each give or take 1. The posterior says 2.5, give or take 0.7. It sits where neither has ever been, and it is surer than both.

The arithmetic is right and the model is not. Two bells five apart do not need an average. They need a question: which of them is wrong? Under your own prior such a distance comes up once in 2,500 cases.

A prior with fat tails asks the question for you. Take a Student law with three degrees of freedom in place of the normal, and the posterior goes to 4.2. The prior lets go when the data insist.
:::

::: practice Before you mix
- Measure the distance first: $\abs{\hat\theta - \mu_0}$ over the root of $\se^2 + \sigma_0^2$. Above 2, stop and find out why. Above 3, do not average.
- Print $\mu_0$, $\sigma_0$ and what they are worth in observations.
- When in doubt, admit more doubt. It gives up a part of the gain and shrinks the loss.
:::

```python check
import numpy as np
from scipy.stats import norm, t as student
import statsmodels.api as sm
d = sm.datasets.macrodata.load_pandas().data
g = 100*np.log(d["realgdp"]).diff().to_numpy()[1:]
s = g.std(ddof=1)
m, se = g[:40].mean(), s/np.sqrt(40)
assert (round(m, 2), round(se, 2), round(s, 2)) == (1.12, 0.14, 0.88)
# the ten years alone say the same about how far a quarter strays
assert round(g[:40].std(ddof=1)/np.sqrt(40), 2) == 0.14
assert (d["year"][40], d["quarter"][40]) == (1969, 1)
w = 0.3**2/(0.3**2 + se**2)
assert (round(w, 2), round(w*m + (1 - w)*0.5, 2)) == (0.82, 1.01)
assert round(1/np.sqrt(1/se**2 + 1/0.3**2), 2) == 0.13
assert round((s/0.3)**2, 1) == 8.6
a = np.corrcoef(g[1:], g[:-1])[0, 1]
assert round(a, 1) == 0.3 and 0.45 < (1 - a)/(1 + a) < 0.55
told = {0.5: [0.04, 0.68, 2.6, 5.8], 1: [0.25, 0.5, 1.25, 2.5],
        2: [0.64, 0.68, 0.8, 1.0]}
rng = np.random.default_rng(1)
z = rng.normal(size=400000)
for s0, row in told.items():
    w = s0**2/(1 + s0**2)
    for off, x in enumerate(row):
        assert np.isclose(w*w + (1 - w)**2*off**2, x)
        # the same by simulation: truth 0, prior centre at -off
        assert abs(np.mean((w*z - (1 - w)*off)**2) - x) < 0.02
        assert (x < 1) == (off**2 < 1 + 2*s0**2)
x = np.linspace(-15, 25, 400001)
def after(prior):
    q = prior*norm.pdf(5, x, 1)
    q /= q.sum()
    m = (x*q).sum()
    return round(m, 1), round(np.sqrt(((x - m)**2*q).sum()), 1)
assert after(norm.pdf(x)) == (2.5, 0.7)
assert after(student.pdf(x, 3))[0] == 4.2
assert 2400 < 1/(2*norm.sf(5/np.sqrt(2))) < 2500
```

=== code | bayes-belief-growth | An optimist and a pessimist read the news
skills: bayes.updating
minutes: 9
level: core

New Year 1959. A pessimist expects no growth at all, an optimist expects 1.5 % a quarter. Each is unsure by 0.3. From then on they read the same newspaper, one quarter at a time, and both obey Bayes' rule.

Before you run it: in which year do they agree to within a tenth of a point?

```python
import numpy as np
import matplotlib.pyplot as plt
import statsmodels.api as sm

# United States: growth of output, % a quarter, 1959 to 2009
d = sm.datasets.macrodata.load_pandas().data
growth = 100*np.log(d["realgdp"]).diff().to_numpy()[1:]
when = (d["year"] + (d["quarter"] - 1)/4).to_numpy()[1:]
# how far a single quarter strays from the average
noise = growth.std(ddof=1)

def read_the_news(centre, spread):
    path = []
    for y in growth:
        # yesterday's posterior is today's prior
        w = spread**2/(spread**2 + noise**2)
        centre = w*y + (1 - w)*centre
        spread = np.sqrt(1 - w)*spread
        path.append((centre, spread))
    return np.array(path)

pessimist = read_the_news(0.0, 0.3)
optimist = read_the_news(1.5, 0.3)
gap = optimist[:, 0] - pessimist[:, 0]

print("        pessimist  optimist    gap")
for year in (1960, 1969, 1984, 2009):
    i = np.flatnonzero(when < year + 1)[-1]
    low, high = pessimist[i, 0], optimist[i, 0]
    print(f"{year}      {low:5.2f}     {high:5.2f}   {gap[i]:5.2f}")
print(f"within 0.1 from {when[gap < 0.1][0]:.0f} on")
print(f"each ends give or take {pessimist[-1, 1]:.2f}")

plt.figure(figsize=(6, 3.7))
for path, colour in ((pessimist, "C2"), (optimist, "C1")):
    centre, spread = path.T
    plt.fill_between(when, centre - 2*spread, centre + 2*spread,
                     color=colour, alpha=0.2, lw=0)
    plt.plot(when, centre, color=colour)
plt.axhline(growth.mean(), color="C3", ls=":")
plt.text(1959.5, 0.02, "the pessimist", color="C2")
plt.text(1959.5, 1.62, "the optimist", color="C1")
plt.ylabel("believed growth, % a quarter")
plt.ylim(-0.3, 1.9)
```

They agree in 1989, after thirty years. Nothing in the news brought them together. Their gap is $1.5 \times 8.6/(8.6 + n)$ after $n$ quarters, whatever the quarters said. Each opinion was worth 8.6 of them, and it was outnumbered.

Look at what the loop keeps from one quarter to the next: two numbers. The whole past is in them, and the order in which it came does not matter. That is elegant, and it has a cost. Both end very sure of one number for fifty years. If growth itself had changed on the way, neither would have noticed. [Module 5](/lab/bayesian-econometrics/#bayes-time-trend) lets the number move.

```python check
n0 = (noise/0.3)**2
assert np.allclose(gap, 1.5*n0/(n0 + np.arange(1, 203)))
assert when[gap < 0.1][0] == 1989.25
mixed = np.random.default_rng(0).permutation(growth)
c, s = 0.0, 0.3
for y in mixed:
    w = s**2/(s**2 + noise**2)
    c, s = w*y + (1 - w)*c, np.sqrt(1 - w)*s
assert np.isclose(c, pessimist[-1, 0]) and np.isclose(s, pessimist[-1, 1])
```

=== read | bayes-belief-interval | Same numbers, two promises
skills: bayes.credible-intervals
minutes: 11
level: core

Back to the 500 loans without a default, and this time there is no officer to ask. Two statisticians put an upper limit on the failure rate. One finds 0.597 %. The other starts from a flat prior, on which every rate is equally likely, and finds 0.596 %.

The numbers agree. The sentences do not.

- **Confidence.** "If the rate were above 0.597 %, then 500 loans without a default would happen in fewer than 5 % of cases."
- **Credible.** "I began with no preference among rates. After these 500 loans I give 95 % to rates below 0.596 %."

The first number solves $(1-\theta)^{500} = 0.05$. The second is the 95 % point of a Beta curve with 1 and 501.

The first sentence speaks about loans that might have been, given the rate. The second sentence speaks about the rate, given the loans that were. "There is a 95 % chance that it is in there" is what most people want to say about any interval. It is a sentence of the second kind, and it needs a prior.

::: statement What each of them promises
Let $C(y)$ be a set computed from the data.

- It is a 95 % **confidence** set if $\P(\theta \in C(y) \mid \theta) \ge 0.95$ for every $\theta$. The average runs over data that might have come.
- It is a 95 % **credible** set if $\P(\theta \in C(y) \mid y) = 0.95$ for the $y$ you have. The average runs over the $\theta$ that might be true.

Let the prior be a proper distribution, with an area of one. If $\theta$ is itself a draw from it, a credible set also covers it in 95 % of all cases:

$$ {#eq:average}
\int \P(\theta \in C(y) \mid \theta)\; p(\theta)\,d\theta = 0.95 .
$$

This remains true if a rule decides when to stop, provided it looks only at the data so far and is sure to stop.
:::

So one promise holds for every truth, and is silent about the sample in your hand. The other holds for the sample in your hand, and over many cases it holds on average, if the truths are spread as your prior says.

::: proof One joint probability, read in two directions
Let $\theta$ come from the prior and $y$ from its law given $\theta$. Look at the probability that $\theta$ lies in $C(y)$. Fix $\theta$ first and average over $\theta$ afterwards: that is the left side of [eq:average]. Fix $y$ first: the inner probability is 0.95 for every $y$, and so is its average.

Now let the data decide when to stop. Write $y$ for all that was seen up to the stop. Its probability given $\theta$ is the product of the usual terms and of the chances of going on or stopping. The latter depend on the data and not on $\theta$. They cancel in Bayes' rule, and the posterior is what it would have been with the number of observations fixed. The argument above then applies word for word.
:::

With many observations, a parameter away from any edge and a smooth prior, the two agree in numbers. The posterior is then nearly a normal around the [maximum likelihood estimate](/lab/maximum-likelihood-numerical-econometrics/#mle-score-information-guide), with the usual standard error.

## Where they part: at an edge

Some numbers cannot be negative: a variance, a share, the reward that people expect for holding shares. In 1980 Merton concluded that estimates of the expected return on the market should build this in explicitly [@merton1980].

Take ten bad years. Shares earned 11 % a year less than bills, with a standard error of 5. The 95 % confidence interval runs from −20.8 to −1.2. **Every number in it is impossible, and you know that.** The method is not broken. It promised to miss in 5 % of samples, and you are holding one of the misses.

Tell the calculation what you know: a flat prior from zero upwards, nothing below. The shortest credible interval is then 0 to 5.0.

| Estimate, in standard errors | 95 % confidence | 95 % credible, zero as the edge |
|---|---|---|
| −2.2 | −4.2 to −0.2 | 0 to 1.0 |
| −1 | −3.0 to 1.0 | 0 to 1.4 |
| 0 | −2.0 to 2.0 | 0 to 2.0 |
| 1 | −1.0 to 3.0 | 0 to 2.7 |
| 3 | 1.0 to 5.0 | 1.1 to 4.9 |

Three standard errors away from the edge the two are nearly the same again.

::: pitfall The credible set pays, too
Fix one truth and count. If it lies 3.3 standard errors from the edge, the credible interval above covers it in only 92.8 % of samples. For truths close to the edge it covers more than 95 %. Added up over all truths, gains and losses cancel. No single truth was promised anything.
:::

Which one do you want? A rule that many people will use, who share no prior, should hold for every truth. A decision about the case on your desk needs the sentence about this case. The two camps have moved towards each other. Roe and Woodroofe found that the credible belts for this very problem behave well by the other camp's count [@roe2000]. Müller and Norets ask of a confidence set that it should also make sense as a description of what is known, near an edge as elsewhere. They construct sets that do [@muller2016].

::: practice Say which promise you make
- Write "95 % of samples" or "95 % chance", and never one when you computed the other.
- Before you compute, ask whether the parameter has an edge, and how many standard errors away the estimate is.
- With an edge nearby, print both intervals, and the raw estimate as well.
- Name the prior. A flat one is a choice too. For the 500 loans the Beta with $a = b = \tfrac12$ is called neutral as well, and it puts the limit at 0.38 %.
:::

```python check
import numpy as np
from scipy.stats import beta, norm
assert round(100*(1 - 0.05**(1/500)), 3) == 0.597
assert round(100*(1 - 0.05**(1/501)), 3) == 0.596
assert round(100*beta.ppf(0.95, 0.5, 500.5), 2) == 0.38
def shortest(est, se=1.0):
    inside = norm.cdf(est/se)
    half = se*norm.ppf(0.5 + 0.95*inside/2)
    if est - half >= 0:
        return est - half, est + half
    return 0.0, est + se*norm.isf(0.05*inside)
told = {-2.2: (0, 1.0), -1: (0, 1.4), 0: (0, 2.0), 1: (0, 2.7),
        3: (1.1, 4.9)}
for est, want in told.items():
    assert np.allclose(np.round(shortest(est), 1), want), shortest(est)
assert np.isclose(shortest(-11, 5)[1], 5.0, atol=0.05)
assert np.allclose([-11 - 1.96*5, -11 + 1.96*5], [-20.8, -1.2])
y = np.arange(-6, 12, 0.002)
S = np.array([shortest(e) for e in y])
def covers(t):
    hit = (S[:, 0] <= t + 1e-12) & (t <= S[:, 1])
    return (norm.pdf(y - t)*hit).sum()*0.002
c = {t: covers(t) for t in np.arange(0, 7, 0.1)}
low = min(c, key=c.get)
assert round(low, 1) == 3.3 and round(c[low], 3) == 0.928
assert min(c[t] for t in c if t < 1.8) > 0.95
# over all truths from zero upwards, gains and losses cancel
extra = np.array(list(c.values())) - 0.95
assert abs(extra.sum() - extra[0]/2) < 0.02 < extra[extra > 0].sum()/10
```

=== codechallenge | bayes-belief-edge | A premium that cannot be negative
skills: bayes.credible-intervals
minutes: 12
level: core

Ten bad years again: −11 % a year, standard error 5. The expected premium cannot be negative, and you have no other opinion. So the posterior is the bell around −11, cut off at zero, with the part above zero scaled up to an area of one.

Write `credible(est, se)`. It returns the shortest interval that holds 95 % of that posterior. Far from the edge it is centred on the estimate. Near the edge it starts at zero.

```python starter
import numpy as np
from scipy.stats import norm

def credible(est, se):
    # the share of the bell that lies above zero
    inside = ...
    # far from the edge: this much to each side of the estimate
    half = ...
    if est - half >= 0:
        return est - half, est + half
    # near the edge: from zero to where 5 % are left
    return 0.0, ...

low, high = credible(-11, 5)
```

```python tests
for est, se in ((-11, 5), (0, 5), (4, 5), (12, 5), (30, 5)):
    t = np.linspace(0, est + 12*se, 400001)
    p = norm.pdf(t, est, se)
    p /= p.sum()
    a, b = credible(est, se)
    assert a >= 0, "nothing below zero is possible"
    share = p[(t >= a) & (t <= b)].sum()
    told = f"for an estimate of {est} it holds {share:.1%}, not 95 %"
    assert abs(share - 0.95) < 0.001, told
    if a > 0:
        assert np.isclose(est - a, b - est), "far away: centred on est"
print(" est.   95 % confidence    95 % credible")
for est in (-11, 0, 4, 12, 30):
    a, b = credible(est, 5)
    print(f"{est:5d}   {est - 9.8:5.1f} to {est + 9.8:5.1f}"
          f"    {a:5.1f} to {b:5.1f}")
print(f"After ten bad years: 0 to {high:.1f} %.")
```

```python solution
import numpy as np
from scipy.stats import norm

def credible(est, se):
    inside = norm.cdf(est/se)
    half = se*norm.ppf(0.5 + 0.95*inside/2)
    if est - half >= 0:
        return est - half, est + half
    return 0.0, est + se*norm.isf(0.05*inside)

low, high = credible(-11, 5)
```

hint: The bell has the share `norm.cdf(est/se)` above zero.
hint: The interval must hold 95 % of what is inside. A central piece with share s reaches `se*norm.ppf(0.5 + s/2)` to each side.
hint: Near the edge, stop where `0.05*inside` of the whole bell lies above: `est + se*norm.isf(...)`.
success: One fact about the world turned an interval of impossible numbers into a usable answer.

=== numeric | bayes-belief-next | Two hundred loans later
skills: bayes.updating
minutes: 3
level: core

The bank had 500 loans without a default. The officer's guess of 0.5 % is worth 400 loans. Now 200 more loans run for a year and three of them fail. What is the chance, in per cent, that the next loan fails?

answer: 0.45
tol: 0.01
unit: %
hint: Add up all loans, the real ones and the ones the opinion is worth. Then add up all failures.
explain: The opinion counts as 400 loans with two failures. In all there are 1,100 loans and five failures, which is 0.45 %. The old posterior was the new prior.

```python check
answer = 100*(2 + 0 + 3)/(400 + 500 + 200)
```

=== quiz | bayes-belief-sentence | What the interval lets you say
skills: bayes.credible-intervals
minutes: 4
level: core

A trial of a wage subsidy finds that it raises employment by 3.0 points, with a standard error of 1.5. The paper prints a 95 % confidence interval of 0.1 to 5.9. Which sentence is true without any further assumption about the effect?

- [ ] There is a 95 % chance that the effect lies between 0.1 and 5.9 points. :: That is a sentence about the effect, given the data. It needs a prior.
- [x] Intervals made in this way cover the true effect in 95 % of trials. :: This is the promise that was made: about the method, whatever the effect.
- [ ] In 95 % of trials the new estimate would land between 0.1 and 5.9. :: Both estimates miss the truth. So on average only 83 % would land there, even if everything is normal.
- [ ] For 95 % of people the subsidy adds between 0.1 and 5.9 points. :: The interval is about the average effect, not about how people differ.
hint: What is random in a confidence interval, the effect or the interval?
explain: The interval moves from trial to trial and the effect stands still. A chance for the effect itself is a credible statement, and its prior must be named.

```python check
import numpy as np
from scipy.stats import norm
assert round(2*norm.cdf(1.96/np.sqrt(2)) - 1, 2) == 0.83
assert np.allclose([3 - 1.96*1.5, 3 + 1.96*1.5], [0.06, 5.94])
```

=== match | bayes-belief-worth | What is this opinion worth?
skills: bayes.updating
minutes: 4
level: core

Five opinions, held before any data. The first three are about a failure rate, the last two about a number that is estimated with standard error $\se$. Match each with what it is worth.

A Beta curve with a = 2 and b = 398 => 400 loans, two of which failed
A flat curve over all rates from 0 to 1 => two loans, one of which failed
A curve with nothing above 1 % => a wall: no run of failures can push the answer past it
A bell whose spread equals the standard error => as much as the whole sample, so the answer lies halfway
A bell whose spread is ten standard errors => a hundredth of the sample, so the answer is nearly the estimate

=== case | bayes-belief-peek | The shop that looked every day
skills: bayes.credible-intervals, bayes.updating
minutes: 8
level: core

An online shop tests a new checkout page against the old one. Every evening it computes the chance that the new page is better. As soon as that chance passes 95 %, it stops and declares a winner. After 30 days without a winner it gives up. The team writes: "Our method is Bayesian, so looking every day does no harm."

A sceptic runs the rule on simulated tests. One day of data measures the effect with a standard error of 1 point.

| Prior spread of the effect | Two identical pages: a "winner" within 30 days | Real effects drawn from that prior: winners that are truly better |
|---|---|---|
| no limit (flat) | 24 % | none can be drawn from it |
| 1 point | 19 % | 97 % |
| 0.2 points | 3 % | 96 % |

With a single look on day 30, the flat prior would declare a winner between identical pages in 5 % of tests.

step: Is the team right that looking every day does no harm?
- [ ] No. Looking often always destroys the meaning of a probability. :: In the last column it does not. When the effects come from the prior, 96 or 97 % of the winners are real, although the shop looked every day.
- [x] Yes, as long as its effects really are spread like its prior. :: Both columns are correct, and they answer different questions. Where nothing is there, looking often makes false winners.
- [ ] Yes. The table shows 96 % and more in every row. :: Only when the effects are drawn from the prior in use. Between identical pages the flat prior finds a winner in one test out of four.
explain: A posterior does not depend on the rule for stopping, and its promise holds on average over the prior. It never promised how often identical pages would win. Deng and co-authors prove the first half for tests like this one [@deng2016]. De Heide and Grünwald show how it breaks down when the prior is a default and not a belief [@deheide2021].

step: Past tests show that most changes to the page move sales by about 0.2 points. The shop has used the flat prior. What should it change first?
- [x] The prior: take the spread of its own past tests. :: With 0.2 points 96 % of the declared winners are real. With the flat prior and the same effects it is 78 %.
- [ ] The looks: one on Mondays is enough. :: Fewer looks help a little, and the prior still believes in effects of any size.
- [ ] The bar: ask for 99 % in place of 95 %. :: A higher bar applied to the wrong prior is a guess at the right answer.
- [ ] Nothing, as a flat prior has no opinion that could mislead. :: It says that an effect of 50 points is as likely as one of 0.2. That is an opinion, and a wild one.
explain: The prior is the place for what the shop knows. Where a prior can be learned from many earlier cases, learn it: that is the subject of [module 4](/lab/bayesian-econometrics/#bayes-hierarchy-table).

step: The board wants a guarantee: false winners in at most 5 % of tests between identical pages, although the team looks every day. What do you offer?
- [ ] The posterior with the spread of 0.2 points, which shows 3 % in the table. :: That is a fact about 30 days. After 300 days it would be 18 %.
- [ ] A 95 % confidence interval, computed anew every evening. :: Each one is right by itself. The chance that one of thirty excludes zero is 28 %.
- [x] A test with p-values that stay valid whenever one looks. :: It is built for that promise. It holds for every truth and any moment of stopping, and it asks for more data in return.
explain: A promise for every truth needs a method that makes it. Johari and co-authors build such p-values for online tests [@johari2022]. Decide which promise you need before you choose the method.

```python check
import numpy as np
from scipy.stats import norm
rng = np.random.default_rng(5)
day = np.arange(1, 31)
def rule(truth, spread=np.inf, day=day):
    daily = truth[:, None] + rng.normal(size=(len(truth), len(day)))
    better = norm.cdf(daily.cumsum(1)/np.sqrt(day + 1/spread**2)) > 0.95
    return better.any(1), better[:, -1]
N = 60000
for spread, told in ((np.inf, 0.24), (1.0, 0.19), (0.2, 0.03)):
    assert abs(rule(np.zeros(N), spread)[0].mean() - told) < 0.009
assert abs(rule(np.zeros(N))[1].mean() - 0.05) < 0.005
for spread, told in ((1.0, 0.97), (0.2, 0.96)):
    truth = spread*rng.normal(size=N)
    assert abs((truth[rule(truth, spread)[0]] > 0).mean() - told) < 0.012
truth = 0.2*rng.normal(size=N)
assert abs((truth[rule(truth)[0]] > 0).mean() - 0.78) < 0.012
long = rule(np.zeros(12000), 0.2, np.arange(1, 301))[0].mean()
assert abs(long - 0.18) < 0.015, long
z = rng.normal(size=(N, 30)).cumsum(1)/np.sqrt(day)
assert abs((abs(z) > 1.96).any(1).mean() - 0.28) < 0.01
```
