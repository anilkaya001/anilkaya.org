---
course: logit
module: logit-why-lpm-fails
title: 1 · A line through 0 and 1
summary: Least squares on zeros and ones promises impossible chances, and its slope is still an average worth having. What it is an average of, and when to trust it.
---

=== read | logit-why-lpm-fails-01 | A chance of −7.5 per cent
skills: logit.lpm-limits
minutes: 9
level: applied
figure: logit/line

In 1996, 944 American voters said whom they would choose, Clinton or Dole. They also placed themselves on a scale from 0, a strong Democrat, to 6, a strong Republican. Write 1 for Dole and 0 for Clinton, and lay a straight line through the answers by least squares.

The line says that 200 strong Democrats vote for Dole with a chance of −7.5 %. The picture beside this lesson lays such a line through 140 simulated students, who passed or failed after some hours of study. Of its 140 promises, 22 lie below 0 or above 100 %.

| Party | 0 | 1 | 2 | 3 | 4 | 5 | 6 |
|---|---|---|---|---|---|---|---|
| Voters | 200 | 180 | 108 | 37 | 94 | 150 | 175 |
| For Dole, % | 1.5 | 6.1 | 6.5 | 29.7 | 74.5 | 82.7 | 95.4 |
| The line, % | −7.5 | 9.8 | 27.1 | 44.4 | 61.7 | 79.0 | 96.3 |

Read the shares for Dole aloud. From 0 to 2 next to nothing happens. From 2 to 4 the share rises by 68 points, and after that slowly again. The line knows only one pace, 17.3 points at every step.

So why does anybody draw it? Because it is quite clear what it is.

::: statement What least squares makes of zeros and ones
Let $y$ be 0 or 1, and let $p(x) = \P(y = 1 \mid x)$ be the chance of a 1 among people with the same $x$.

1. The average of $y$ at $x$ is $p(x)$. So least squares looks for the straight line that comes closest to $p(x)$, in squared distance, averaged over the people.
2. The variance of $y$ at $x$ is $p(x)\{1 - p(x)\}$. It is largest where people are split, and zero where they all agree.
:::

::: proof Two lines
At each $x$ the difference $y - p(x)$ has the mean zero. So for any line $a + bx$

$$
\E(y - a - bx)^2 = \E(y - p(x))^2 + \E(p(x) - a - bx)^2,
$$

and the first part does not care about $a$ and $b$. For the variance use $y^2 = y$: it is $p - p^2$.
:::

This line is called the **linear probability model**. The name promises too much. It is not a model of a chance but the best straight approximation to one. Three things follow.

- *It leaves the range.* A line that climbs crosses 0 and 1 somewhere. Here 200 of 944 people stand beyond.
- *It is wrong in a pattern.* It is 21 points too high for those who lean towards the Democrats, and 13 too low for those who lean the other way. More voters would not cure this.
- *Its errors are not equally wide.* The usual standard error assumes that they are, so take [the robust one](/lab/ordinary-least-squares/#ols-robust-pieces). Here it is the smaller one, 0.35 points against 0.43. The voters at the two ends hold the slope, and they hardly disagree.

::: practice When the line will do
- The only regressor is itself a yes or a no. Then the line goes through the two shares exactly, as every curve would.
- You want an average difference, as in an experiment, and nobody will use the fitted chance of a single person.
:::

Economists still argue about the line. In 1980 Spector and Mazzeo told their colleagues that least squares is inappropriate for such data [@spector1980]. In 2001 Angrist argued that much of the trouble comes from asking for coefficients instead of effects. Straight approximations stand on his list of simple ways out [@angrist2001]. Who is right depends on what the slope is an average of, and that can be worked out.

```python check
import numpy as np
import statsmodels.api as sm
d = sm.datasets.anes96.load_pandas().data
t = d.groupby("PID").vote.agg(["count", "mean"])
assert len(d) == 944
assert t["count"].tolist() == [200, 180, 108, 37, 94, 150, 175]
share = 100*t["mean"].to_numpy()
assert np.round(share, 1).tolist() == [1.5, 6.1, 6.5, 29.7, 74.5, 82.7, 95.4]
X = sm.add_constant(d.PID)
fit = sm.OLS(d.vote, X).fit()
line = 100*(fit.params["const"] + fit.params["PID"]*np.arange(7))
assert np.round(line, 1).tolist() == [-7.5, 9.8, 27.1, 44.4, 61.7, 79, 96.3]
assert round(share[4] - share[2]) == 68
assert round(100*fit.params["PID"], 1) == 17.3
assert ((fit.fittedvalues < 0) | (fit.fittedvalues > 1)).sum() == 200
assert (round(line[2] - share[2]), round(share[4] - line[4])) == (21, 13)
robust = sm.OLS(d.vote, X).fit(cov_type="HC3")
assert round(100*robust.bse["PID"], 2) == 0.35
assert round(100*fit.bse["PID"], 2) == 0.43
```

=== read | logit-why-lpm-fails-02 | Wrong about everybody, right on average
skills: logit.lpm-limits
minutes: 11
level: advanced
figure: logit/slope

Lay an S-shaped curve through the same 944 answers, the logit of the next module. It climbs 10 points a step, averaged over the voters. The line climbs 17. Which of the two is wrong?

Neither. Both are averages of the same climb, and they give different people a different say.

::: statement The slope of the line is an average of slopes
Let $x$ have the mean $\mu$, the variance $\sigma_x^2$ and the density $f$. Let $p$ be smooth, and nowhere steeper than some fixed number. Write $1(x>t)$ for 1 if $x$ lies above $t$, and 0 if not. In a large sample the slope of the line is

$$ {#eq:weights}
\begin{aligned}
b &= \int p'(t)\,\omega(t)\,dt,\\
\omega(t) &= \frac{\E[(x-\mu)\,1(x>t)]}{\sigma_x^2}.
\end{aligned}
$$

1. The weights are never negative and add up to one. They are largest at the mean of $x$ and fade towards both ends.
2. If $x$ is normal, then $\omega = f$. The slope is exactly the average slope of the curve over the people, $\E[p'(x)]$, **whatever the curve looks like**.
3. If $x$ moves in steps of one, the integral is a sum: each climb from step to step, times the weight at that step.
:::

::: proof One covariance
The slope is $b = \Cov(x, p(x))/\sigma_x^2$. Walk from $\mu$ to $x$ and add up what $p$ climbs on the way:

$$
p(x) = p(\mu) + \int p'(t)\,\big[1(x>t) - 1(\mu>t)\big]\,dt .
$$

Only $1(x>t)$ changes with $x$. So the covariance goes inside the integral, where $\Cov(x, 1(x>t)) = \E[(x-\mu)1(x>t)]$. That is the formula.

This weight rises as long as $t < \mu$ and falls after that, because its slope is $-(t-\mu)f(t)/\sigma_x^2$. It is zero at both ends, so it is never negative. Put $x$ itself in the place of $p(x)$. Its slope is one and so is the line's, so the weights add up to one.

For the normal law the density has the slope $f'(t) = -(t-\mu)f(t)/\sigma_x^2$. That is the slope of $\omega$ as well. Both start at zero, so they are the same.

If $x$ moves in steps, $1(x>t)$ does not change between two of them, and neither does $\omega(t)$. Let $p$ climb evenly in between, and the integral is the sum.
:::

**For a normal regressor the line is wrong about nearly everybody and right on average.** The students in the picture beside this lesson show it. Their hours of study are nearly normal. The curve climbs 16.3 points an hour, averaged over the 140, and the line 15.7. Yet at 5.4 hours the curve climbs 36, and at 10 hours next to nothing.

The voters are not normal at all. They crowd at both ends of the scale.

| Step | 0 to 1 | 1 to 2 | 2 to 3 | 3 to 4 | 4 to 5 | 5 to 6 |
|---|---|---|---|---|---|---|
| Climb, points | 4.6 | 0.4 | 23.2 | 44.7 | 8.2 | 12.8 |
| Weight, % | 11.7 | 18.5 | 20.3 | 20.2 | 18.0 | 11.3 |

Multiply and add, and you have 17.3, to the last digit. The two steep steps lead to the independents and away from them. There are 37 independents among 944 voters. Yet the line gives these two steps 40 % of the weight, because they divide the whole sample into halves that lie far apart. An average over the voters hears mostly from the ends, where the curve is flat. So it says 10.

Which one do you want? If you ask what one step along the scale means for a voter taken at random, the answer is 10. The 17 answers another question. Compare every two voters, step for step, and let each pair count by the square of its distance.

::: pitfall A slope for the few
Yitzhaki worked out such weights for incomes [@yitzhaki1996]. The richest tenth can count for more than all others together. If incomes are lognormal, a standard deviation of 0.9 in their logarithms is enough. A line through "owns a house" and income is then a line about the rich. Take the logarithm of income, or a curve.
:::

::: example 32 students
Fourteen of 32 students learned economics a new way, and the file says whose grade improved [@spector1980]. They return in the next two modules. With grades and a test score held fixed, a line gives the new way 38 points. The average effect from a logit is 36. On the average the two agree. But the line promises five of the students a chance below zero.
:::

::: practice Before you trust the slope
- Draw the shares in groups of $x$, and the line through them.
- Look at how $x$ is spread. A long tail or two camps make the slope an average over few people.
- Put the average slope of a logit beside it. If the two are far apart, say who gets which weight.
:::

One thing no average can do: tell you about a person. There the line has nothing to offer, and the next module begins.

```python check
import numpy as np
import statsmodels.api as sm
from scipy.stats import norm
d = sm.datasets.anes96.load_pandas().data
X = sm.add_constant(d.PID)
line, curve = sm.OLS(d.vote, X).fit(), sm.Logit(d.vote, X).fit(disp=0)
p = curve.predict()
assert round(100*(curve.params["PID"]*p*(1 - p)).mean()) == 10
share = d.groupby("PID").vote.mean().to_numpy()
far = d.PID - d.PID.mean()
w = np.array([(far*(d.PID > k)).sum() for k in range(6)])/(far**2).sum()
climb = np.diff(share)
assert np.round(100*climb, 1).tolist() == [4.6, 0.4, 23.2, 44.7, 8.2, 12.8]
assert np.round(100*w, 1).tolist() == [11.7, 18.5, 20.3, 20.2, 18.0, 11.3]
assert np.isclose(w @ climb, line.params["PID"]) and np.isclose(w.sum(), 1)
assert 0.40 < w[2] + w[3] < 0.41 and (d.PID == 3).sum() == 37
# the line as an average over pairs, by the square of their distance
v, x = d.vote.to_numpy(float), d.PID.to_numpy(float)
i, j = np.triu_indices(len(x), 1)
i, j = i[x[i] != x[j]], j[x[i] != x[j]]
pair, apart = (v[i] - v[j])/(x[i] - x[j]), (x[i] - x[j])**2
assert np.isclose((pair*apart).sum()/apart.sum(), line.params["PID"])
# normal x: exact for any curve, here three of them
z = norm.ppf((np.arange(400000) + 0.5)/400000)
for g, slope in ((lambda t: 1/(1 + np.exp(-3*(t - 1.5))), None),
                 (lambda t: norm.cdf(0.7*t + 1), None),
                 (lambda t: 0.5 + 0.5*np.sin(2*t), None)):
    b = (g(z)*z).mean()/(z*z).mean()
    mean = ((g(z + 1e-4) - g(z - 1e-4))/2e-4).mean()
    assert abs(b - mean) < 1e-4
# incomes: the weight of the richest tenth
for s, more in ((0.8, False), (0.9, True)):
    x = np.exp(s*z)
    q = np.quantile(x, 0.9)
    top = ((x - x.mean())*np.maximum(x - q, 0)).mean()/x.var()
    assert (top > 0.5) == more, (s, top)
# the students
e = sm.datasets.spector.load_pandas().data
S = sm.add_constant(e[["PSI", "GPA", "TUCE"]])
fit = sm.OLS(e.GRADE, S).fit()
gain = sm.Logit(e.GRADE, S).fit(disp=0).get_margeff(dummy=True).margeff[0]
assert (round(100*fit.params["PSI"]), round(100*gain)) == (38, 36)
assert (fit.fittedvalues < 0).sum() == 5
```

=== code | logit-why-lpm-fails-03 | 944 voters, one line, one curve
skills: logit.lpm-limits
minutes: 11
level: applied

The code lays a line and a logistic curve through the voters. Then it takes the line's slope apart, step by step, and puts it together again.

Before you run it: the line missed by up to 21 points. How far off will the curve be at its worst, and where?

```python
import numpy as np
import matplotlib.pyplot as plt
import statsmodels.api as sm

d = sm.datasets.anes96.load_pandas().data
party, dole = d["PID"], d["vote"]  # 1 is Dole, 0 is Clinton
X = sm.add_constant(party)
line = sm.OLS(dole, X).fit(cov_type="HC3")
curve = sm.Logit(dole, X).fit(disp=0)

shares = dole.groupby(party).mean().to_numpy()
voters = dole.groupby(party).size().to_numpy()
steps = np.arange(7)
at = sm.add_constant(steps)
print("party  voters  for Dole   line   curve")
for k in steps:
    print(f"{k:5d}  {voters[k]:6d}  {shares[k]:8.1%} "
          f"{line.predict(at)[k]:6.1%}  {curve.predict(at)[k]:6.1%}")

# the weight of a step: how far apart it puts the two sides
far = party - party.mean()
weight = [(far*(party > k)).sum()/(far**2).sum() for k in range(6)]
climb = 100*np.diff(shares)
print(f"\nslope of the line: {100*line.params['PID']:.1f} points a step")
print(f"weighted average of the six climbs: {weight @ climb:.1f}")

p = curve.predict()
slopes = 100*curve.params["PID"]*p*(1 - p)
print(f"average slope of the curve over the voters: {slopes.mean():.1f}")

fine = np.linspace(-0.3, 6.3, 200)
plt.figure(figsize=(6, 3.9))
plt.axhspan(-20, 0, color="C2", alpha=0.12, lw=0)
plt.plot(fine, 100*line.predict(sm.add_constant(fine)), color="C2")
plt.plot(fine, 100*curve.predict(sm.add_constant(fine)), color="C1")
plt.scatter(steps, 100*shares, s=voters, color="C0", zorder=3)
plt.text(1.4, 31, "line", color="C2")
plt.text(2.35, 6, "curve", color="C1")
plt.ylim(-14, 104)
plt.xlabel("party, from strong Democrat to strong Republican")
plt.ylabel("for Dole, %")
```

At its worst the curve is off by 11 points, at 4. At 2, where the line misses by 21, it misses by 7. People who only lean to a party vote almost like its members. So the shares jump where a smooth curve can only climb.

Three numbers, 17.3, 17.3 and 10.2, say what the last lesson proved. The line's slope is a weighted average of the climbs, and the weights are not the voters.

```python check
low, high = 100*curve.predict(at)[2], 100*curve.predict(at)[4]
assert (round(low - 100*shares[2]), round(100*shares[4] - high)) == (7, 11)
assert np.abs(curve.predict(at) - shares).argmax() == 4
gap = 100*np.abs(line.predict(at) - shares)
assert gap.argmax() == 2 and round(gap[2]) == 21
assert round(slopes.mean(), 1) == 10.2
assert round(100*line.params["PID"], 1) == round(weight @ climb, 1) == 17.3
```

=== interactive | logit-why-lpm-fails-04 | Try to part the two slopes
skills: logit.lpm-limits
minutes: 8
level: applied
param: steep | Steepness of the curve | 0.3 to 4 by 0.1 | 1.5
param: centre | Where the curve is half-way | −2 to 2 by 0.1 | 0
param: tail | Long tail of x to the right | 0 to 1.2 by 0.1 | 0

The true chances follow the curve. Below it you see how people are spread along $x$. The straight line is what least squares finds in a very large sample. Two numbers are printed: the slope of the line, and the average slope of the curve over the people.

With the tail at 0 the people are normal. Try everything the first two sliders allow to make the two numbers differ. Then give $x$ a tail.

```python
import numpy as np
import matplotlib.pyplot as plt
from scipy.stats import norm

steep, centre, tail = {{steep}}, {{centre}}, {{tail}}
z = norm.ppf((np.arange(100000) + 0.5)/100000)
x = z if tail == 0 else (np.exp(tail*z) - 1)/tail
x = (x - x.mean())/x.std()

def curve(x):
    return 1/(1 + np.exp(-steep*(x - centre)))

p = curve(x)
slope = np.mean(x*p)
line = p.mean() + slope*x
over = np.mean((line < 0) | (line > 1))
print(f"slope of the line:          {slope:.3f}")
print(f"average slope of the curve: {np.mean(steep*p*(1 - p)):.3f}")
print(f"people with a promise below 0 or above 1: {over:.0%}")

fine = np.linspace(-3, 5, 300)
plt.figure(figsize=(6, 3.9))
crowd, edge = np.histogram(x, bins=np.linspace(-3, 5, 81), density=True)
plt.fill_between((edge[1:] + edge[:-1])/2, -0.35,
                 -0.35 + 0.28*crowd/crowd.max(),
                 color="C3", alpha=0.4, lw=0)
plt.plot(fine, p.mean() + slope*fine, color="C2")
plt.plot(fine, curve(fine), color="C1")
for edge in (0, 1):
    plt.axhline(edge, color="C3", lw=0.8, ls=":")
plt.xlim(-3, 5)
plt.ylim(-0.36, 1.35)
plt.xlabel("x, in standard deviations")
plt.ylabel("chance of a yes")
```

It cannot be done. As long as the people are normal, the two numbers agree to the last digit. They do so even where the line promises impossible chances to three people in ten.

With a tail they part, and in both directions. If the curve climbs among the many, the line is too flat. If it climbs far out among the few, the line is too steep, because it listens to them.

So the impossible chances are not what spoils a slope. Put the first two sliders back to 1.5 and 0, and the tail to 1.2. One promise in a hundred is impossible now, and the line has less than half of the average slope. Chen, Martin and Wooldridge came to the same verdict in 2023: to have most fitted values between 0 and 1 is neither necessary nor sufficient [@chen2023].

```python check
def both(steep, centre, tail):
    x = z if tail == 0 else (np.exp(tail*z) - 1)/tail
    x = (x - x.mean())/x.std()
    p = 1/(1 + np.exp(-steep*(x - centre)))
    slope = np.mean(x*p)
    line = p.mean() + slope*x
    return (slope, np.mean(steep*p*(1 - p)),
            np.mean((line < 0) | (line > 1)))
# at every place of the two sliders the same three digits are printed
for steep in np.arange(3, 41)/10:
    for centre in np.arange(-20, 1)/10:
        a, b, _ = both(steep, centre, 0)
        assert f"{a:.3f}" == f"{b:.3f}", (steep, centre)
assert round(both(4, 2, 0)[2], 2) == 0.31
flat, tall = both(1.5, 0, 1), both(1.5, 2, 1)
assert flat[0] < 0.6*flat[1] and tall[0] > 1.8*tall[1]
nearly = both(1.5, 0, 1.2)
assert round(nearly[2], 2) == 0.01 and nearly[0] < 0.45*nearly[1]
```

=== quiz | logit-why-lpm-fails-05 | Below zero
skills: logit.lpm-limits
minutes: 4
level: applied

With party, views, age, education and income in it, the line gives one voter a chance of −23 % to choose Dole. What do you do?

- [ ] Write 0 % for this voter and leave the others as they are. :: The voters who got 5 or 20 % come from the same line and are just as doubtful.
- [ ] Leave this voter out as an outlier. :: The voter is an ordinary strong Democrat. The line is what is odd.
- [ ] Throw the line away, since nothing in it can be right. :: Its slope is still an average of real differences.
- [x] Use the line for average differences, and a curve for single chances. :: Each for what it can do. That is all the impossible number tells you.
hint: Is the trouble in this person or in the shape?
explain: A chance below zero is an honest sign that a straight line has reached the end of its range. Cutting it off hides the sign and leaves the misfit.

```python check
import statsmodels.api as sm
d = sm.datasets.anes96.load_pandas().data
X = sm.add_constant(d[["PID", "selfLR", "age", "educ", "income"]])
fit = sm.OLS(d.vote, X).fit()
assert round(100*fit.fittedvalues.min()) == -23
assert d.PID[fit.fittedvalues.idxmin()] == 0
```

=== quiz | logit-why-lpm-fails-06 | Who counts in the slope
skills: logit.lpm-limits
minutes: 4
level: advanced

You lay a line through "owns a house", yes or no, and yearly income. Incomes have a long tail to the right. Whose differences decide the slope?

- [ ] Those of everybody, equally :: That is so if incomes are normal, which they are not.
- [ ] Those of people with a typical income, who are the most :: The weights look at distance as well as at numbers.
- [x] Mostly those of the rich, although they are few :: They lie far from the mean, and the wide stretch between them carries much of the weight.
- [ ] Those near a chance of one half, where the curve is steepest :: There the differences are largest. How much they count depends on income alone.
hint: The weight comes from the spread of income and never looks at houses.
explain: The rich own houses whether they earn a little more or not, so the line comes out flat. With the logarithm of income everybody gets nearly the same say.

=== truefalse | logit-why-lpm-fails-07 | A coin and a coupon
skills: logit.lpm-limits
minutes: 3
level: applied

A shop draws by lot who gets a coupon, and notes who buys. A line and a logit are fitted with the coupon as the only regressor. Both give exactly the same two chances of buying.

answer: true
hint: How many different chances does either of them have to fit?
explain: There are two groups and two numbers to choose, so both go through the two shares. A curve has nothing to bend between two points. The quarrel about the line begins with the third value of $x$.
