---
course: causalml
module: causalml-policy
title: 5 · From effects to decisions
summary: What a rule is worth, why it praises itself, how to judge it from old files, and why the averages of a system that learns are too low.
---

=== read | causalml-policy-value | The neediest, or those who gain most?
skills: causalml.policy-value
minutes: 10
level: advanced

The office has tossed its coins and knows who gains: 2.50 for the youngest, 1.00 at forty, −0.50 for the oldest. Next year it has 1,000 places for 2,000 people. A place costs 0.50. Who should get one?

The office has always helped the neediest, the half of the people who will earn least without a course. An analyst proposes the half with the largest gain. And a tired official says: draw lots.

| The 1,000 places go to | Gain for each place, after its cost |
|---|---|
| a lottery | +0.50 |
| the people with the lowest expected pay | +0.50 |
| the people with the largest gain | +1.25 |

Choosing the neediest does no better than drawing lots. In this office the young and the old earn least. The young gain a lot, the old lose, and together they gain what everybody gains.

**A forecast of need is not a forecast of gain.**

Need may still decide. To help the poor first is a choice of values, and no data can make it for you. Data can say what it costs: here 0.75 for every place. Haushofer and others weighed this for cash transfers in Kenya. Choosing only the most deprived was attractive there only to a planner with an extreme taste for redistribution [@haushofer2025].

## Only the side of the line counts

If there are places enough, the rule is short: train everybody whose gain is larger than the cost. Here these are all people under 46 years and 8 months.

::: statement What a rule is worth, and what a wrong guess costs
A rule $\pi(x)$ is 1 for the people it treats and 0 for the others. Each treatment has the gain $\tau(x)$ and the cost $c$. The value of the rule is $V(\pi) = \E[\pi(x)(\tau(x) - c)]$.

1. No rule beats the one that treats where $\tau(x) > c$.
2. Suppose a guess of the gain is nowhere wrong by more than $\delta$, and you treat where the guess is above $c$. Let the share of people whose gain lies within $\delta$ of the cost be at most $2\kappa\delta$. Then your rule loses at most $2\kappa\,\delta^2$ against the best one.
:::

::: proof Who is on the wrong side
*First.* A person adds $\tau(x) - c$ if treated and nothing if not. The sum is largest if exactly those are treated who add something positive.

*Second.* A person is on the wrong side only if the cost lies between the gain and the guess. Then the gain is within $\delta$ of the cost. At most a share $2\kappa\delta$ of the people is in this position, and each of them loses $|\tau(x) - c| \le \delta$. Multiply.
:::

Here is the square again. Twice the mistake costs four times as much, and a tenth of the mistake costs a hundredth. The people whom you put on the wrong side are those for whom it hardly matters.

::: example Five years off
The best age limit is 46.7 years, and with it the course is worth 0.667 for each person on the list. Set the limit at 41.7 and you get 0.643, a loss of 3.5 %. Ten years off costs 14 %. A machine that is rather wrong about every gain may still draw a very good line.
:::

## One experiment judges every rule

The value of a rule can be read off an experiment. Give each person a [score](/lab/causal-machine-learning/#causalml-robust-twice) $\psi_i$, whose mean among people alike is their gain. Then

$$ {#eq:value}
\hat V(\pi) = \frac1n\sum_{i=1}^{n} \pi(x_i)\,(\psi_i - c).
$$

The scores are computed once. After that any rule is an average over the people it picks, also one that nobody has ever used. So write down the rules that would be allowed, and take the one with the highest value. Suppose that the list of allowed rules is not too rich. Then this misses the best of them by an amount of order $1/\sqrt n$, as Kitagawa and Tetenov showed [@kitagawa2018]. No method can do better in general. Athey and Wager extended it to data without a coin toss, with the doubly robust score [@athey2021].

::: pitfall Quoting the number that won
The chosen rule had the highest value *among the people who chose it*. That is the best of many again, and it is flattered. The next code shows by how much.
:::

::: practice Before you compute a rule
- Say what counts, need, gain or both, and write it into the value.
- Allow only rules that may be used: lawful, simple, and not open to tricks by the applicants.
- Quote the value on people who had no part in choosing the rule.
:::

```python check
import numpy as np
u = np.linspace(-1, 1, 2000001)
net = 1 - 1.5*u - 0.5
V = lambda limit: np.mean(np.where(u <= limit, net, 0))
assert abs(net.mean() - 0.5) < 1e-4
rng = np.random.default_rng(1)
n = 2000000
a = rng.uniform(-1, 1, n)
base = 20 - 5*a**2 + rng.normal(size=n)*5**0.5
poor = base < np.median(base)
gain = 1 - 1.5*a - 0.5
assert abs(gain[poor].mean() - 0.5) < 0.01
assert abs(gain[a < np.median(a)].mean() - 1.25) < 0.01
assert round(40 + 20/3, 1) == 46.7 and abs(V(1/3) - 0.6667) < 1e-3
assert abs(V(1/3 - 0.25) - 0.643) < 1e-3
assert abs(1 - V(1/3 - 0.25)/V(1/3) - 0.035) < 1e-3
assert abs(1 - V(1/3 - 0.5)/V(1/3) - 0.14) < 2e-3
```

=== interactive | causalml-policy-dial | The top of a hill is flat
skills: causalml.policy-value
minutes: 6
level: advanced
param: limit | Train people up to this age | 20 to 60 by 1 | 36
param: cost | Cost of a place | 0 to 2 by 0.25 | 0.5
param: people | People in the experiment | 500 to 8000 by 500 | 2000

One experiment, and all rules of the form "train everybody up to this age". The dotted curve shows what each limit is truly worth, for each person on the list. The solid curve is what the experiment says.

Find the best limit with the first slider. Then go five years past it and see what that costs. After that, look for the highest point of the solid curve: would you have chosen well?

```python
import numpy as np
import matplotlib.pyplot as plt

limit, cost, n = {{limit}}, {{cost}}, int({{people}})
rng = np.random.default_rng(1)
age = rng.uniform(20, 60, n)
u = (age - 40)/20
went = (rng.random(n) < 0.5)*1.0
pay = 20 - 5*u**2 + went*(1 - 1.5*u) + 2.5*rng.normal(size=n)

# a score whose mean, among people of one age, is their gain
forecast = np.polyval(np.polyfit(age, pay, 3), age)
score = 2*(2*went - 1)*(pay - forecast)

limits = np.arange(20, 61)
said = [np.mean((age <= a)*(score - cost)) for a in limits]
v = (limits - 40)/20
true = ((1 - cost)*v - 0.75*v**2 + (1 - cost) + 0.75)/2

best, chosen = limits[np.argmax(true)], limits[np.argmax(said)]
here = int(limit) - 20
print(f"limit {limit}: truly worth {true[here]:+.3f}")
print(f"best limit {best}: worth {true.max():+.3f}")
print(f"the experiment prefers {chosen}: it says {max(said):+.3f}, "
      f"and that is worth {true[chosen - 20]:+.3f}")

plt.figure(figsize=(6, 3.7))
plt.axhline(0, color="C3", lw=0.6)
plt.plot(limits, true, color="C3", ls=":", label="what it is worth")
plt.plot(limits, said, color="C1", label="what the experiment says")
plt.plot([limit, limit], [true[here], said[here]], "o", color="C0")
plt.xlabel("train everybody up to this age")
plt.ylabel("value for each person on the list")
plt.legend()
```

Near its top a hill is flat, so a limit that is a little wrong costs next to nothing. Here the highest point of the solid curve stands at 53, six years too far. Whoever follows it still gets 0.63 of the possible 0.67. And this draw is an unlucky one: with 2,000 people, three experiments of four put the top within four years of the best limit.

Raise the cost to 2, and only people up to 27 are worth a place. Lower it to 0, and everybody up to 53 is.

```python check
assert best == 47 and true.max() - true[42 - 20] < 0.03
assert abs(true[np.argmax(true)] - 0.6667) < 0.001
assert chosen == 53 and round(true[chosen - 20], 2) == 0.63
```

=== code | causalml-policy-rule | A rule that praises itself
skills: causalml.policy-value
minutes: 12
level: advanced

A hundred offices make the same experiment with 2,000 people each. Every office looks for the best simple rule: one answer out of ten, one border, and training on one side of it. The first 1,000 people choose the rule. Then its value is measured three times: on these people, on the other 1,000, and in truth.

In world A the gain falls with age. In world B everybody gains 0.50, which is exactly what a place costs. No rule is worth anything there. What will the winning rules of world B say of themselves?

```python
import numpy as np
import matplotlib.pyplot as plt

def office(rng, gain, fall, n=2000, cost=0.5):
    X = rng.normal(size=(n, 10))
    # the first answer is age, from -1 to 1
    X[:, 0] = rng.uniform(-1, 1, n)
    went = (rng.random(n) < 0.5)*1.0
    pay = (20 - 5*X[:, 0]**2 + 2*X[:, 1] + X[:, 2]
           + went*(gain - fall*X[:, 0]) + 2*rng.normal(size=n))
    # forecast pay from curves in three answers, then score everybody
    W = np.column_stack([np.ones(n), X[:, :3], X[:, 0]**2])
    left = pay - W @ np.linalg.lstsq(W, pay, rcond=None)[0]
    return X, 2*(2*went - 1)*left - cost

def best_rule(X, net):
    # for every answer, the value of training up to each border
    order = np.argsort(X, axis=0)
    up_to = np.cumsum(net[order], axis=0)/len(net)
    above = up_to[-1] - up_to
    values = np.stack([up_to, above])
    side, i, j = np.unravel_index(values.argmax(), values.shape)
    return j, X[order[i, j], j], side

def picks(X, rule):
    j, border, side = rule
    return (X[:, j] <= border) == (side == 0)

rng = np.random.default_rng(53)
rows = {}
for world, gain, fall in (("A", 1.0, 1.5), ("B", 0.5, 0.0)):
    out = []
    for _ in range(100):
        X, net = office(rng, gain, fall)
        first = np.arange(len(net)) < 1000
        rule = best_rule(X[first], net[first])
        chosen = picks(X, rule)
        truth = chosen*(gain - fall*X[:, 0] - 0.5)
        out.append([np.mean((chosen*net)[first]),
                    np.mean((chosen*net)[~first]),
                    truth.mean(), rule[0] == 0])
    rows[world] = np.array(out)
    own, others, worth, by_age = rows[world].mean(axis=0)
    print(f"world {world}: the rule says {own:.2f} of itself, "
          f"others say {others:.2f}, it is worth {worth:.2f}")
    print(f"         it uses age in {by_age:.0%} of the offices")

plt.figure(figsize=(6, 3.6))
bins = np.linspace(-0.4, 0.6, 33)
plt.hist(rows["B"][:, 0], bins, color="C2", alpha=0.6,
         label="by those who chose it")
plt.hist(rows["B"][:, 1], bins, color="C1", alpha=0.6, label="by others")
plt.axvline(0, color="C3", ls=":")
plt.xlabel("world B: value of the winning rule, as measured")
plt.ylabel("offices")
plt.legend(loc="upper left")
```

In world B the winning rules promise 0.18 for every person on the list, and they are worth nothing. Each office had compared thousands of rules, and the best of thousands is a lucky one. The other 1,000 people say so at once.

World A is kinder. There is something to find, nearly every office finds age, and the winner praises itself by only 0.06. The flattery is greatest where there is least to gain.

Sometimes no second half can be spared. Andrews, Kitagawa and McCloskey have worked out intervals for a winner that allow for its luck [@andrews2024].

```python check
a, b = rows["A"].mean(axis=0), rows["B"].mean(axis=0)
assert round(b[0], 2) == 0.18 and abs(b[1]) < 0.02 and abs(b[2]) < 1e-9, b
assert round(a[0] - a[1], 2) == 0.06 and abs(a[1] - a[2]) < 0.02, a
assert a[3] > 0.97
```

=== read | causalml-policy-old | Judge a rule that nobody has tried
skills: causalml.policy-value
minutes: 10
level: advanced

For years the officers had two courses to give: computers or a language. A guideline with dice told them which. People with little schooling got the language with a chance of 80 %, the others with 20 %.

A consultant has 4,000 old files and some new rules in mind. The consultant's way to judge a rule is short. Keep the files in which the person happened to get what the rule would have given, and average their pay.

| Rule | Average of the matching files | The truth |
|---|---|---|
| computers for everybody | 20.96 | 20.00 |
| language for the better schooled, computers for the others | 20.65 | 20.65 |
| as the officers do it | 20.01 | 20.01 |
| language for everybody | 19.07 | 20.50 |

The rule that looks best is the worst of the four.

The files that match "computers for everybody" are mostly those of well-schooled people, because the officers gave them computers. Such people earn more with any course. The average did not measure the rule. It measured whom the officers had liked it for.

## Let the rare files speak louder

::: statement The value of a rule from old files
In the old files the action $a$ was drawn with the known chance $p(a \mid x)$. Let $\pi(x)$ be the action that a new rule would take, and let $p(\pi(x) \mid x) > 0$ for every $x$. Let $m(x, a)$ be any forecast of the outcome made without these files. Then the value of the new rule is

$$ {#eq:old}
V(\pi) = \E\Big[\,m(x, \pi(x)) + \frac{\1\{a = \pi(x)\}}{p(a \mid x)}\,\big(y - m(x, a)\big)\Big].
$$

It holds for every forecast $m$, even for $m = 0$.
:::

::: proof One file at a time
Fix $x$ and write $a^\ast = \pi(x)$. The bracket has a second part only if the old action was $a^\ast$, and that happened with chance $p(a^\ast \mid x)$. So the mean of the second part is

$$
\begin{aligned}
p(a^\ast \mid x)\cdot\frac{\E[y \mid x, a^\ast] - m(x, a^\ast)}{p(a^\ast \mid x)}&\\
= \E[y \mid x, a^\ast] - m(x, a^\ast)&.
\end{aligned}
$$

Add the first part, and $m$ is gone. What is left is the mean outcome under the new action. Average over $x$.
:::

A file with the chance 0.2 speaks for five people. This is the weighting of [module 3](/lab/causal-machine-learning/#causalml-robust-overlap), with rules in the place of treatments. The forecast $m$ changes nothing on average, but everything in precision. Without it the consultant's answers swing by 0.4 to 0.7 from one set of 4,000 files to the next. With a plain regression as the forecast they swing by 0.06 to 0.08.

So a rule can be judged before anybody has used it. In 2010 Li and others did this with the records of 33 million visits to the front page of a news site. In these records the stories had been chosen at random. That was enough to compare new ways of choosing, without showing a single story [@li2010]. Dudík and others added the forecast [@dudik2014].

::: pitfall A system that never throws dice
Many systems always take the action with the highest forecast. Their files have chances of 1 and 0. No weight can help then, because nobody was ever given anything else. **What was never tried cannot be judged.**
:::

::: practice What to ask of any system that decides
1. Store the chance of each action at the moment it is taken. It cannot be found out afterwards.
2. Leave a few per cent to chance. This is the price of being able to learn anything later.
3. Report how many equal voices the matching files are worth, beside the value.
4. A rule chosen as the best of many is judged on files that had no part in the choice.
:::

```python check
import numpy as np
rng = np.random.default_rng(1)
n = 3000000
s = rng.normal(size=n)
p = np.where(s < 0, 0.8, 0.2)
b = (rng.random(n) < p)*1.0
y = 20 + 2*s + b*(0.5 + s) + 2*rng.normal(size=n)
assert round(y.mean(), 2) in (20.01, 20.02, 20.00)
for new, naive, true in ((0*s, 20.96, 20.00), (0*s + 1, 19.07, 20.50),
                         ((s > 0)*1.0, 20.65, 20.65)):
    same = b == new
    w = same/np.where(b == 1, p, 1 - p)
    assert abs(y[same].mean() - naive) < 0.02, y[same].mean()
    assert abs((20 + 2*s + new*(0.5 + s)).mean() - true) < 0.01
    assert abs((w*y).mean() - true) < 0.05
    m = 19 + s
    assert abs((m + w*(y - m)).mean() - true) < 0.02
spread = []
for _ in range(400):
    k = rng.integers(n, size=4000)
    x, a, z, q = s[k], b[k], y[k], p[k]
    W = np.column_stack([np.ones(4000), x, a, a*x])
    f = np.linalg.lstsq(W, z, rcond=None)[0]
    row = []
    for new in (0*x, 0*x + 1, (x > 0)*1.0):
        w = (a == new)/np.where(a == 1, q, 1 - q)
        g = lambda t: f[0] + f[1]*x + t*(f[2] + f[3]*x)
        row += [(w*z).mean(), (g(new) + w*(z - g(a))).mean()]
    spread.append(row)
sd = np.std(spread, 0)
assert 0.38 < sd[::2].min() and sd[::2].max() < 0.72, sd
assert 0.055 < sd[1::2].min() and sd[1::2].max() < 0.095, sd
```

=== codechallenge | causalml-policy-logs | Old files, a new rule
skills: causalml.policy-value
minutes: 11
level: advanced

Write `value(rule, s, a, y, chance, forecast)`. It gets a rule, the old files, and a forecast of the outcome, and it returns the value of the rule with its standard error.

- `rule(s)` gives the action, 0 or 1, that the new rule would take.
- `a` is the action that was taken, and `chance` is the chance that this action had.
- `forecast(s, a)` forecasts the outcome of a person with schooling `s` under the action `a`.

```python starter
import numpy as np

def value(rule, s, a, y, chance, forecast):
    new = rule(s)
    # one over the chance where the files agree with the rule, else 0
    weight = ...
    # the forecast under the new action, repaired by the matching files
    piece = ...
    return piece.mean(), piece.std()/np.sqrt(len(y))
```

```python tests
def files(rng, n=4000):
    s = rng.normal(size=n)
    language = np.where(s < 0, 0.8, 0.2)
    a = (rng.random(n) < language)*1
    y = 20 + 2*s + a*(0.5 + s) + 2*rng.normal(size=n)
    return s, a, y, np.where(a == 1, language, 1 - language)
def fit(s, a, y):
    W = np.column_stack([np.ones(len(y)), s, a, a*s])
    b = np.linalg.lstsq(W, y, rcond=None)[0]
    return lambda s, a: b[0] + b[1]*s + a*(b[2] + b[3]*s)
rng = np.random.default_rng(12)
model = fit(*files(rng)[:3])
s, a, y, chance = files(rng)
rules = {"computers for everybody": (lambda s: 0*s, 20.00),
         "language for everybody": (lambda s: 0*s + 1, 20.50),
         "language for the schooled": (lambda s: (s > 0)*1, 20.65)}
for name, (rule, truth) in rules.items():
    v, se = value(rule, s, a, y, chance, model)
    match = y[a == rule(s)].mean()
    print(f"{name} (se {se:.2f})")
    print(f"  files {match:.2f}  yours {v:.2f}  truth {truth:.2f}")
    assert se < 0.12, "subtract the forecast before you weigh"
    assert abs(v - truth) < 3.5*se, "weigh by one over the chance"
v, se = value(rules["language for everybody"][0], s, a, y, chance,
              lambda s, a: 0*s)
assert abs(v - 20.5) < 4*se and se > 0.3, "any forecast must be allowed"
```

```python solution
import numpy as np

def value(rule, s, a, y, chance, forecast):
    new = rule(s)
    weight = (a == new)/chance
    piece = forecast(s, new) + weight*(y - forecast(s, a))
    return piece.mean(), piece.std()/np.sqrt(len(y))
```

hint: `(a == new)` is true where the old action agrees with the rule. Divide it by `chance`.
hint: Start from `forecast(s, new)` and add the weighted mistake of the forecast.
hint: The mistake is made on what was really done: `y - forecast(s, a)`.
success: Three rules judged, and not one person was sent anywhere.

=== read | causalml-policy-bandit | Good luck is asked again, bad luck is not
skills: causalml.adaptive-data
minutes: 11
level: advanced
figure: causalml/letters

The office tries four letters that invite people to the course. In truth they are equally good: each is answered by 20 people in 100. Nobody knows that.

So the office sends 25 of each and then lets a computer decide. The next person always gets the letter that has done best so far, until 1,000 letters are out.

Here is what the files show at the end, on average over 4,000 such campaigns. The letters are sorted by how often they were sent.

| | Most sent | Second | Third | Least sent |
|---|---|---|---|---|
| Letters sent | 854 | 87 | 33 | 26 |
| Answers, per cent | 20.5 | 17.4 | 15.1 | 13.2 |

Four equal letters, and a clear ranking. Take any one of them, the one with the photograph, say. On average its files show 16.6 per cent instead of 20.

Where did the missing answers go? A letter that starts with bad luck is dropped, and its bad luck stands in the files for ever. A letter that starts with good luck is sent again, and the new answers bring it back to earth. **Good luck is asked again. Bad luck is not.**

::: statement The average of an arm
A system chooses one of several arms for each person, in any way that depends only on the past. An outcome from arm $k$ has the mean $\mu_k$, whatever happened before. At the end the arm has been used $N_k \ge 1$ times, and the average of its outcomes is $\bar y_k$. Then

$$ {#eq:arm}
\E[\bar y_k] - \mu_k = -\,\frac{\Cov(N_k, \bar y_k)}{\E[N_k]}.
$$
:::

So the average is too low exactly when an arm is used more often if it does well. That is what every sensible system does. With a fixed plan the covariance is zero, and so is the bias.

::: proof Count the total, not the average
Let $T_k = N_k\,\bar y_k$ be the total from arm $k$. When the system chooses the arm, it knows only the past. So each choice of arm $k$ adds $\mu_k$ to the expected total, and $\E[T_k] = \mu_k\,\E[N_k]$. The total is fair. Now

$$
\begin{aligned}
\Cov(N_k, \bar y_k) &= \E[N_k\,\bar y_k] - \E[N_k]\,\E[\bar y_k]\\
&= \E[N_k]\,\big(\mu_k - \E[\bar y_k]\big).
\end{aligned}
$$

Divide by $\E[N_k]$.
:::

::: example Two arms, three people
Each of two equal arms, normal with mean 0 and spread 1, is tried once. The better one is tried a second time. The mean of the larger of two such numbers is $1/\sqrt\pi = 0.564$. An arm wins half of the time. So its first draw adds 0.282 to the expected average if it wins and −0.282 if it loses. A winner's draw is averaged with a fresh one, which halves it: $0.141 - 0.282 = -0.141$. A loser keeps the whole of its bad draw.
:::

## What the system is for

Such systems are called **bandits**, after the one-armed machines in casinos. Thompson proposed one in 1933: use each arm as often as you believe it to be the best [@thompson1933]. Lai and Robbins showed in 1985 how little such a system has to lose [@lai1985]. They are the right tool for *earning while you learn*: fewer people get the bad letter.

They are the wrong tool for *measuring*. Averages that are too low were proved for a wide class of such systems [@nie2018]. And the arm that comes out on top has a second flaw, with the opposite sign: it was chosen because it looked good.

There is a middle way for a common case, a pilot that shall end with one choice. Kasy and Sautmann's design holds back from sending everybody to the leader, because its rivals must be known well enough to be ruled out [@kasy2021].

::: pitfall The test at the end
With Thompson's system and 1,000 letters, the most sent letter beats the least sent "significantly" in one campaign of five, although all four are the same. A test that was made for fixed plans does not know that luck chose the sample.
:::

::: practice If the data were collected by a system that learns
- Find out whether the chances were stored. Then each outcome can be weighted by one over the chance it had at that moment, and the average is fair again.
- These weights can be large. Hadad and others show how to tame them and get intervals that hold [@hadad2021].
- Keep a small group with fixed shares beside the system. It answers the question "how much better?" for ever.
:::

## Looking back

This course gave a machine five jobs. Each time it was asked only for what it is good at, and somebody else checked the answer.

| Module | What the machine was asked | What kept it honest |
|---|---|---|
| [1](/lab/causal-machine-learning/#causalml-selection-twice) | Which columns forecast pay? | A second question: which forecast the course? |
| [2](/lab/causal-machine-learning/#causalml-orthogonal-floor) | What is to be expected of this person? | Two mistakes must meet, and only strangers judge |
| [3](/lab/causal-machine-learning/#causalml-robust-twice) | Who was likely to be treated? | A picture of who has a counterpart |
| [4](/lab/causal-machine-learning/#causalml-heterogeneity-honest) | Who gains most? | A half of the people that took no part in the search |
| 5 | Whom to treat? | Files with chances, and people who did not choose the rule |

A machine that predicts well can answer a causal question, if you ask it only for what it is good at and check its answer twice.

```python check
import numpy as np
rng = np.random.default_rng(1)
x, z = rng.normal(size=(1000000, 2)), rng.normal(size=1000000)
won = x[:, 0] > x[:, 1]
mean = np.where(won, (x[:, 0] + z)/2, x[:, 0])
used = 1 + won
assert abs(mean.mean() + 1/(4*np.sqrt(np.pi))) < 0.004
assert round(1/(4*np.sqrt(np.pi)), 3) == 0.141
assert abs(mean.mean() + np.cov(used, mean)[0, 1]/used.mean()) < 0.003
R = 2500
for how in ("leader", "thompson"):
    N = np.full((R, 4), 25.0)
    S, i = rng.binomial(25, 0.2, size=(R, 4))*1.0, np.arange(R)
    for _ in range(900):
        look = S/N if how == "leader" else rng.beta(1 + S, 1 + N - S)
        a = (look + 1e-9*rng.random((R, 4))).argmax(1)
        N[i, a] += 1
        S[i, a] += rng.random(R) < 0.2
    m, o = S/N, np.argsort(-N, 1)
    ms, Ns = np.take_along_axis(m, o, 1), np.take_along_axis(N, o, 1)
    if how == "leader":
        told = np.array([0.205, 0.174, 0.151, 0.132])
        assert np.abs(ms.mean(0) - told).max() < 0.005, ms.mean(0)
        assert np.abs(Ns.mean(0) - [854, 87, 33, 26]).max() < 14, Ns.mean(0)
        assert abs(m.mean() - 0.166) < 0.003
    else:
        t = (ms[:, 0] - ms[:, 3])/np.sqrt(0.16/Ns[:, 0] + 0.16/Ns[:, 3])
        assert 0.15 < np.mean(t > 1.96) < 0.25, np.mean(t > 1.96)
```

=== code | causalml-policy-letters | Four letters, one system
skills: causalml.adaptive-data
minutes: 12
level: advanced

Now the letters differ a little: 16, 18, 20 and 24 answers in 100. Thompson's system runs the campaign. For each letter it keeps [a belief](/lab/bayesian-econometrics/#bayes-belief-idea) about the share of answers. For the next person it draws one number from each belief and sends the letter with the largest draw. A letter that is probably bad is sent now and then, and a hopeless one hardly ever.

Two hundred campaigns run side by side, 1,000 letters each. Before you run it, guess how many of the 1,000 will be the best letter, and whose average will be furthest from its truth.

```python
import numpy as np
import matplotlib.pyplot as plt

rng = np.random.default_rng(5)
truth = np.array([0.16, 0.18, 0.20, 0.24])
runs, letters = 200, 1000
sent = np.zeros((runs, 4))
answers = np.zeros((runs, 4))
row = np.arange(runs)
story = np.zeros((letters, 4))

for t in range(letters):
    # the belief after a answers to n letters: a beta curve
    a, b = 1 + answers, 1 + sent - answers
    choice = rng.beta(a, b).argmax(axis=1)
    sent[row, choice] += 1
    answers[row, choice] += rng.random(runs) < truth[choice]
    story[t] = np.bincount(choice, minlength=4)/runs

average = answers/np.maximum(sent, 1)
print(f"{'true':>6s}{'sent':>7s}{'average':>9s}{'bias':>8s}")
for k in range(4):
    print(f"{truth[k]:6.0%}{sent[:, k].mean():7.0f}"
          f"{average[:, k].mean():9.1%}"
          f"{average[:, k].mean() - truth[k]:+8.1%}")
print(f"answers in all: {answers.sum(axis=1).mean():.0f} of 1,000")
print(f"with equal shares: {1000*truth.mean():.0f}")

plt.figure(figsize=(6, 3.7))
width = 50
x = np.arange(width, letters + 1)
for k, colour in enumerate(["C3", "C0", "C2", "C1"]):
    smooth = np.convolve(story[:, k], np.ones(width)/width, "valid")
    plt.plot(x[::5], 100*smooth[::5], color=colour,
             label=f"{truth[k]:.0%}")
plt.xlabel("letters sent so far")
plt.ylabel("share of the last 50, per cent")
plt.legend(title="true share")
```

The best letter gets more than half of the 1,000, and a campaign brings 215 answers instead of 195. That is what the system is for.

All four averages in the files are too low. Over 6,000 such campaigns, instead of 200, each of the three weaker letters loses more than two points, and the best one less than one. Their order is still right here, but the gaps are not. The best letter seems to beat the one with 18 answers in 100 by 7.6 points, and in truth it is 6.

```python check
bias = average.mean(axis=0) - truth
assert (bias < -0.007).all() and bias.min() > -0.03 and bias.argmin() == 1
assert sent[:, 3].mean() > 500 and round(answers.sum(1).mean()) == 215
gap = average[:, 3].mean() - average[:, 1].mean()
assert round(100*gap, 1) == 7.6 and round(1000*truth.mean()) == 195
```

=== numeric | causalml-policy-bias | How far off?
skills: causalml.adaptive-data
minutes: 3
level: advanced

A shop lets a system choose between adverts. Over many campaigns an advert was shown 400 times on average. The covariance between how often it was shown and its measured share of clicks, in per cent, was 200. By how many percentage points is its measured share off, on average? Give the sign.

answer: -0.5
tol: 0.01
hint: The bias is minus the covariance over the expected number of uses.
explain: −200/400 = −0.5 points. The advert was shown more often when it did well, so its bad beginnings weigh too much.

```python check
answer = -200/400
```

=== match | causalml-policy-goals | Four goals, four designs
skills: causalml.adaptive-data, causalml.policy-value
minutes: 4
level: advanced

Each team below wants something different. Which way of collecting data serves it? Ask what the team will do with its last number.

Find out how much better the new letter is than the old one => Half and half until the end, with a number of people fixed in advance
Lose as few customers as possible while finding out => Send each version as often as you believe it to be the best
Pick one of six letters after a pilot of three weeks => Move people towards the leaders, but keep testing the close rivals
Judge fifty new rules without running any of them => Keep files in which every action had a known chance above zero

=== case | causalml-policy-portal | The new rule is 14 per cent better
skills: causalml.policy-value, causalml.adaptive-data
minutes: 9
level: advanced

A job portal shows each visitor one of 20 kinds of advert. Its system picks the kind with the highest forecast, and in 5 % of the visits it picks at random. A team wants to replace the system. It has tried 300 new rules on last month's 30 million visits, without showing anything new to anybody.

| | Clicks in 1,000 visits | How it was computed |
|---|---|---|
| the system as it runs | 21.0 | all visits |
| best new rule | 24.0 | visits where the shown advert agrees with the rule |
| best new rule | 21.9 (0.5) | the random 5 %, weighted |
| the same rule | 21.2 (0.5) | the random 5 % of the month before, weighted |

step: Why is the second row so much higher than the third?
- [x] The two agree most often where a click was likely anyway. :: The matching visits are not a sample of all visits.
- [ ] The second row uses more visits, so it is more precise. :: More visits make a number steadier. They do not move it by two points.
- [ ] Weighting always lowers a result. :: It can go either way. It makes rare matches speak louder.
explain: The matching visits show whom the old system liked the advert for. The random visits show what the advert does.

step: Why is the fourth row lower than the third?
- [ ] The portal had a bad month, and every rule suffered from it. :: The system as it runs would have to be compared for that. There is a nearer reason.
- [ ] Older visits are worth less. :: They had no part in the choice, and that makes them worth more here.
- [x] The rule had been lucky on last month's visits. :: It was the best of 300 there. With 300 unrelated rules that alone is worth almost three standard errors. These overlap, so it is less.
explain: Choosing and measuring on the same visits flatters the winner. The month before did not take part in the choice.

step: The team asks to switch off the random 5 %, "because they cost clicks". What do you answer?
- [ ] Yes, once the new rule is running they are no longer needed. :: Then the next rule cannot be judged, and nobody will notice if this one grows stale.
- [x] No: rows three and four depend on them, and so does every later answer. :: What was never tried cannot be judged.
- [ ] Yes, because 30 million visits are enough. :: Without chance, no number of visits shows what a different advert would have done.
explain: The random visits are the price of knowing. The portal may lower the share, but not to zero.

```python check
import numpy as np
from scipy.stats import norm
assert round(24.0/21.0 - 1, 2) == 0.14
z = np.linspace(-9, 9, 180001)
top = np.trapz(z*300*norm.pdf(z)*norm.cdf(z)**299, z)
assert 2.8 < top < 2.95, top
assert 0.05*30000000/20 == 75000
assert round(1000*(0.0214/75000)**0.5, 1) == 0.5
```
