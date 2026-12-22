---
course: var
module: var-identification
title: 5 · Shocks with a name
summary: Four ways to call a surprise demand, supply or policy, what each one assumes, and what all of them agree on.
---

=== read | var-identification-cloud | One cloud, every story
skills: var.shock-identification
minutes: 9
level: advanced

In the last quarter of 2008 American output grew by 5.8 points less than the past could explain, and inflation came in 10.1 points too low. In the summer of 1974 output surprised by −3.5 and inflation by +3.9. Did demand fall, or did supply fail?

Fit a VAR to growth and inflation, and draw every quarter as a point. The surprise in growth points to the right, the surprise in inflation up. The 198 quarters make a cloud.

To tell a story is to lay two axes through that cloud and to read each point by its place on them. An axis called *demand* points up and to the right: more output, higher prices. An axis called *supply* points to the right and down: more output, lower prices. A quarter is then so much demand and so much supply.

Now turn the axes a little. The cloud does not mind.

::: statement Every turn fits
Let the surprises $u_t$ of $k$ series have variance $\Sigma = PP'$, where $P$ is square and has an inverse. Then a square $B$ gives $u_t = Be_t$, with uncorrelated shocks of variance one, exactly when

$$
B = PQ, \qquad QQ' = I.
$$

All these $B$ give the same forecasts and the same normal likelihood. The matrix $Q$ has $k(k-1)/2$ free numbers: one angle for two series, three for three series, ten for five.
:::

::: proof Why nothing else can happen
The variance of $Be_t$ is $BB'$. If $BB' = PP'$, put $Q = P^{-1}B$. Then $QQ' = P^{-1}PP'(P^{-1})' = I$. The other way round, $(PQ)(PQ)' = PQQ'P' = PP'$.

Forecasts use the lag coefficients only. A normal likelihood uses these and $\Sigma$, and $Q$ is in neither. A square matrix has $k^2$ entries, and $QQ' = I$ is $k(k+1)/2$ equations. The difference is $k(k-1)/2$.
:::

So for two series exactly one number is missing, an angle. The data can never supply it from means and covariances. The order of [module 3](/lab/vector-autoregression/#var-irf-fevd-01) picks one angle out of a whole circle.

## What every story agrees on

Ask for no more than that the names make sense. A demand shock moves output and prices the same way, a supply shock moves them opposite ways. That leaves an arc of 81 degrees. Walk along it from one end to the other, and read the two quarters all the way.

| In standard deviations | Demand | Supply |
|---|---|---|
| Summer of 1974 | −1.1 to +1.7 | −2.2 to −1.4 |
| Last quarter of 2008 | −4.7 to −1.8 | −1.1 to +4.3 |

In 1974 supply failed, whatever the angle. In 2008 demand fell, whatever the angle. What supply did in 2008 the data do not say, and neither does anybody who shows you one number for it. Read every quarter this way, add up what each shock left behind, and you have what is called a *historical decomposition*.

Other questions have hardly any answer. How much of the surprises in output comes from demand? Between 3 % and 100 %.

**Identification is not all or nothing: some questions have the same answer in every story.**

::: pitfall The missing angle leaves no trace
A regression with a missing variable at least runs with a poor fit. Here nothing looks wrong. The shocks are uncorrelated, the bands are narrow, the likelihood is as high as it can be. A wrong angle passes every test that uses means and covariances, because the right one would give the same values.
:::

::: practice Before you choose an angle
- Draw the cloud, and mark the quarters you want to talk about.
- Ask what all admissible angles agree on. If your question is among those things, you need no stronger assumption.
- If it is not, say in one sentence who supplies the missing number, and why they should know it.
:::

```python check
import numpy as np
import statsmodels.api as sm
d = sm.datasets.macrodata.load_pandas().data
y = np.column_stack([400*np.log(d["realgdp"]).diff(),
                     400*np.log(d["cpi"]).diff()])[1:]
when = (d["year"] + (d["quarter"] - 1)/4).to_numpy()[5:]
T = len(y)
X = np.column_stack([np.ones(T - 4)]
                    + [y[4 - l:T - l] for l in range(1, 5)])
u = y[4:] - X @ np.linalg.lstsq(X, y[4:], rcond=None)[0]
P = np.linalg.cholesky(u.T @ u/len(u))
z = np.linalg.solve(P, u.T).T
a = np.radians(np.arange(-90, 90, 0.05))
supply = P @ np.array([np.cos(a), np.sin(a)])
demand = P @ np.array([-np.sin(a), np.cos(a)])
fits = ((supply[0] > -1e-9) & (supply[1] < 1e-9)
        & (demand[0] > -1e-9) & (demand[1] > -1e-9))
assert round(fits.sum()*0.05) == 81 or round(fits.sum()*0.05, 1) == 80.5
a = a[fits]
def reads(quarter):
    p = z[when == quarter][0]
    dem = -np.sin(a)*p[0] + np.cos(a)*p[1]
    sup = np.cos(a)*p[0] + np.sin(a)*p[1]
    return [round(v, 1) for v in (dem.min(), dem.max(),
                                  sup.min(), sup.max())]
assert list(np.round(u[when == 2008.75][0], 1)) == [-5.8, -10.1]
assert list(np.round(u[when == 1974.5][0], 1)) == [-3.5, 3.9]
assert reads(1974.5) == [-1.1, 1.7, -2.2, -1.4], reads(1974.5)
assert reads(2008.75) == [-4.7, -1.8, -1.1, 4.3], reads(2008.75)
share = np.sin(a)**2
assert round(100*share.min()) == 3 and round(100*share.max()) == 100
```

=== interactive | var-identification-dial | Turn the axes
skills: var.shock-identification
minutes: 7
level: advanced
param: turn | Turn of the axes, in degrees | −90 to 90 by 2 | −90
param: quarter | The quarter you ask about (2008.75: the last of 2008) | 1960.25 to 2009.5 by 0.25 | 2008.75

Here is the cloud of 198 quarters with its two axes. The large dot is the quarter you ask about. Two broken lines lead to it: so much demand, then so much supply.

Turn the axes slowly from −90 to 0. Watch when the sign of supply changes in 2008. Then find the turn at which a demand shock leaves no mark on output in the long run.

```python
import numpy as np
import matplotlib.pyplot as plt
import statsmodels.api as sm
from statsmodels.tsa.api import VAR

turn, quarter = np.radians({{turn}}), {{quarter}}
d = sm.datasets.macrodata.load_pandas().data
when = (d["year"] + (d["quarter"] - 1)/4).to_numpy()[5:]
y = np.column_stack([400*np.log(d["realgdp"]).diff(),
                     400*np.log(d["cpi"]).diff()])[1:]
model = VAR(y).fit(4)
u = model.resid

# a right angle in the round cloud, laid back into this one
P = np.linalg.cholesky(u.T @ u/len(u))
supply = P @ np.array([np.cos(turn), np.sin(turn)])
demand = P @ np.array([-np.sin(turn), np.cos(turn)])
shocks = np.linalg.solve(np.column_stack([demand, supply]), u.T).T
# whatever the turn: uncorrelated, variance one
assert np.allclose(shocks.T @ shocks/len(u), np.eye(2))

i = np.argmin(np.abs(when - quarter))
step = shocks[i, 0]*demand
plt.figure(figsize=(6, 3.7))
plt.scatter(u[:, 0], u[:, 1], s=9, color="C3")
for name, axis, colour in [("demand", demand, "C1"),
                           ("supply", supply, "C2")]:
    plt.plot([-3*axis[0], 3*axis[0]], [-3*axis[1], 3*axis[1]],
             color=colour)
    plt.text(*(3.7*axis), name, color=colour, ha="center", va="center")
plt.plot([0, step[0], u[i, 0]], [0, step[1], u[i, 1]], "--", color="C0")
plt.scatter(*u[i], s=60, color="C0", zorder=3)
plt.xlim(-14, 16)
plt.ylim(-14, 9)
plt.xlabel("surprise in growth, points")
plt.ylabel("surprise in inflation, points")

print(f"{when[i]:.2f}: demand {shocks[i, 0]:+.1f}, "
      f"supply {shocks[i, 1]:+.1f} standard deviations")
print(f"demand makes {np.sin(turn)**2:.0%} of output's surprises")
for_ever = np.linalg.inv(np.eye(2) - model.coefs.sum(axis=0))
print(f"in the long run one demand shock moves output by "
      f"{(for_ever @ demand)[0]/4:+.1f} %")
ok = (min(demand[0], demand[1], supply[0], -supply[1]) > -1e-9)
print("the names fit the signs" if ok else
      "the names do not fit the signs")
```

At every turn the code checks that the two shocks are uncorrelated and have variance one. It never complains, because it has no reason to.

At −90 demand alone moves output within the quarter, which is the order "output first". Near −54 its long-run mark on output is zero. Both angles stand on the arc where the names make sense, and so does everything between them.

=== read | var-identification-four | Four ways to earn a name
skills: var.shock-identification, var.external-instruments
minutes: 12
level: advanced

One number is missing. Economists have offered four kinds of knowledge for it.

**A zero today.** Costs move prices at once and output only from the next quarter on. Then all of output's surprise is demand. This is the order of module 3, and it stands at one end of the arc.

**A zero for ever.** Demand can lift output for years, but not for all time. Blanchard and Quah named their shocks this way: the disturbance with a permanent effect on output is supply, the other is demand [@blanchard1988].

**Signs.** Ask only for the direction of the responses and keep every angle that obeys. Uhlig did so for monetary policy. He fixed the signs for prices, reserves and the rate, left output free, and found the effect on it ambiguous [@uhlig2005].

**A witness from outside.** Find a series that one shock moves and the others do not. Mertens and Ravn read the reasons for changes in tax law and kept those that had nothing to do with the state of the economy [@mertens2013]. Gertler and Karadi took the jumps of interest rates in the minutes around policy announcements [@gertler2015].

::: statement The long-run zero and the witness
**Long run.** Take a stable system of two series, the first of them a growth rate, and let $\Phi(1) = (I - A_1 - \dots - A_p)^{-1}$ be the sum of all responses. If the second shock has no long-run effect on the *level* of the first series, then

$$ {#eq:long}
B = \Phi(1)^{-1}L, \qquad LL' = \Phi(1)\,\Sigma\,\Phi(1)',
$$

with $L$ lower triangular.

**Witness.** Let $m_t$ be a series with $\E[m_te_{1t}] = \alpha \neq 0$ and $\E[m_te_{jt}] = 0$ for every other shock. Then $\E[u_tm_t] = \alpha\,b_1$, where $b_1$ is the first column of $B$. What one point of series $i$ brings to series $j$ is

$$ {#eq:witness}
\frac{\Cov(u_{jt}, m_t)}{\Cov(u_{it}, m_t)}.
$$
:::

::: proof Both in a few lines
**Long run.** After a surprise, the level of the first series ends up higher by the sum of all its growth responses. For the shocks these sums are $\Phi(1)B$. Its square is known: $\Phi(1)BB'\Phi(1)' = \Phi(1)\Sigma\Phi(1)'$. The assumption puts a zero into the upper right corner, so $\Phi(1)B$ is lower triangular. Only one such root exists (up to signs), the Cholesky factor $L$. Solve for $B$.

**Witness.** Put $u_t = Be_t$. Then $\E[u_tm_t] = B\,\E[e_tm_t]$, and the last factor is $\alpha$ in the first place and zero elsewhere. That picks the first column. In the ratio $\alpha$ cancels. It is the instrumental-variable estimate with $m_t$ as the instrument for the surprise in series $i$.
:::

## The same cloud under all four

How much of the surprises in American output comes from demand?

| The angle comes from | Demand's share |
|---|---|
| a zero today | 100 % |
| a zero for ever | 65 %, with a 90 % band from 24 to 99 |
| signs | anything from 3 to 100 % |
| four oil crises as a witness | 53 %, at an angle where the names do not fit |

The first number is not a finding. The assumption says it. The second is estimated, and badly, because it rests on the sum of all responses for ever, extrapolated from four lags. Faust and Leeper showed what an economy must obey for that sum to be reliable [@faust1997]. Blanchard and Quah met the same width in their own data. At four quarters, the contribution of demand ran from 40 to over 95 % under their alternative assumptions.

And the witness? Oil was cut in the autumns of 1973, 1978 and 1980 and in the summer of 1990 [@hamilton2011]. On average growth surprised by +2.2 points in those quarters, and inflation by +1.9. The shock that they point to lifts output and prices together, so nobody would call it supply. But neither average is as far as two standard errors from zero. A test at 5 % allows five angles in six, and with them every share from 0 to 100 %. This witness mumbles.

::: pitfall A witness can fail in two ways
**Too weak.** If $\Cov(u_{it}, m_t)$ is near zero, the ratio jumps about, and its usual interval is wrong. It needs an interval that does not lean on strength [@montielolea2021proxy]. The reasoning is that of [weak instruments](/lab/instrumental-variables-2sls/#iv2sls-weak-test).

**Too well informed.** An announcement of the central bank moves rates, and it also tells the market what the bank thinks of the economy. Nakamura and Steinsson found that expected growth *rises* after a surprise increase in rates [@nakamura2018]. Then the witness speaks for two shocks at once.
:::

::: pitfall What all four take for granted
Each of the four writes today's surprises as a mixture of today's shocks. That fails when people know more than the system hears.

Firms learn today of a tax cut that starts next quarter. They hire a little at once, and twice as much when it comes. A VAR sees the hiring and not the news. Then today's news makes only 25 % of the variance of its surprise, and last quarter's news makes 56 %. No angle repairs that, and no longer record.

Leeper, Walker and Yang worked it out for taxes that people see coming [@leeper2013]. The cure is a series that hears the news when people do. A witness inside a [projection](/lab/vector-autoregression/#var-projections-idea) can do without the assumption, as long as it needs no lags as controls [@stock2018].
:::

::: practice One sentence for each way
- Zero today: "Within a quarter, output does not react to costs." Say why a quarter is short enough.
- Zero for ever: "Demand leaves no mark on output in the long run." Show how the answer moves with the number of lags.
- Signs: report the ends of the set, not only its middle.
- Witness: print the strength first, then argue why nobody else moves it.
:::

```python check
import numpy as np
import statsmodels.api as sm
d = sm.datasets.macrodata.load_pandas().data
y = np.column_stack([400*np.log(d["realgdp"]).diff(),
                     400*np.log(d["cpi"]).diff()])[1:]
when = (d["year"] + (d["quarter"] - 1)/4).to_numpy()[5:]
T = len(y)
def fit(z):  # many records at once: record, quarter, series
    X = np.concatenate([np.ones((len(z), T - 4, 1))] + [
        z[:, 4 - l:T - l] for l in range(1, 5)], axis=2)
    Xt = X.transpose(0, 2, 1)
    B = np.linalg.solve(Xt @ X, Xt @ z[:, 4:])
    u = z[:, 4:] - X @ B
    S = u.transpose(0, 2, 1) @ u/(T - 4)
    A = sum(B[:, 1 + 2*l:3 + 2*l] for l in range(4)).transpose(0, 2, 1)
    F = np.linalg.inv(np.eye(2) - A)
    L = np.linalg.cholesky(F @ S @ F.transpose(0, 2, 1))
    q = np.linalg.solve(np.linalg.cholesky(S), np.linalg.solve(F, L))
    return B[0], u[0], S[0], q
B, u, S, q = fit(y[None])
assert round(100*q[0, 0, 1]**2) == 65
assert round(np.degrees(np.arctan2(q[0, 1, 0], q[0, 0, 0]))) == -54
rng, n, R = np.random.default_rng(1), len(u), 1000
start = rng.integers(0, n - 7, size=(R, n//8 + 1))
e = u[(start[:, :, None] + np.arange(8)).reshape(R, -1)[:, :n]]
z = np.repeat(y[None], R, axis=0)
for t in range(4, T):
    x = np.concatenate([z[:, t - l] for l in range(1, 5)], axis=1)
    z[:, t] = B[0] + x @ B[1:] + e[:, t - 4] - u.mean(0)
low, high = np.quantile(100*fit(z)[3][:, 0, 1]**2, [0.05, 0.95])
assert abs(low - 24) < 5 and abs(high - 99) < 1.5, (low, high)
cut = np.isin(when, [1973.75, 1978.75, 1980.75, 1990.5])
assert list(np.round(u[cut].mean(0), 1)) == [2.2, 1.9]
m = cut - cut.mean()
t = u.T @ m/np.sqrt(np.diag(S)*(m @ m))
assert np.all(t < 2) and np.all(t > 1)
# the shock they point to moves output and prices the same way
assert np.all(u.T @ m > 0)
a = np.linalg.solve(np.linalg.cholesky(S), u.T @ m)
assert round(100*a[1]**2/(a @ a)) == 53
# at which angles is demand unrelated to the crises, by a test at 5 %?
turn = np.radians(np.arange(-90, 90, 0.5))
z = np.linalg.solve(np.linalg.cholesky(S), u.T)
demand = np.cos(turn)[:, None]*z[1] - np.sin(turn)[:, None]*z[0]
fine = np.abs(demand @ m) < 1.96*np.sqrt(m @ m)
assert 0.8 < fine.mean() < 0.86, fine.mean()
assert np.ptp(np.sin(turn[fine])**2) > 0.99
# hiring is half the news of today and all the news of last quarter:
# the surprise of a VAR with many lags, and whose news stands in it
news = rng.normal(size=100001)
hires, p = 0.5*news[1:] + news[:-1], 12
X = np.column_stack([np.ones(len(hires) - p)] + [
    hires[p - l:-l] for l in range(1, p + 1)])
G = np.linalg.solve(X.T @ X, X.T @ hires[p:])
w = hires[p:] - X @ G
heard = [100*np.corrcoef(w, v)[0, 1]**2 for v in
         (news[1 + p:], news[p:-1])]
assert np.allclose(heard, [25, 56], atol=1.5), heard
# exactly: w is 0.5, 0.75, -0.375, ... times the news of each quarter
c = np.r_[0.5, 0.75*(-0.5)**np.arange(40)]
assert np.isclose(c @ c, 1) and list(np.round(100*c[:2]**2)) == [25, 56]
```

=== code | var-identification-america | The same data under every name
skills: var.shock-identification
minutes: 12
level: advanced

What does a demand shock do to the level of output? One line comes from the zero today, one from the zero for ever. The shaded area holds the answer of *every* angle whose names obey the signs.

Before you run it, think about the shaded area. If the record were ten times as long, would it be narrower?

```python
import numpy as np
import matplotlib.pyplot as plt
import statsmodels.api as sm
from statsmodels.tsa.api import VAR

d = sm.datasets.macrodata.load_pandas().data
when = (d["year"] + (d["quarter"] - 1)/4).to_numpy()[5:]
y = np.column_stack([400*np.log(d["realgdp"]).diff(),
                     400*np.log(d["cpi"]).diff()])[1:]
model, H = VAR(y).fit(4), 40
u, Phi = model.resid, model.ma_rep(H)
S = u.T @ u/len(u)
P = np.linalg.cholesky(S)

def axes(turn):
    supply = P @ np.array([np.cos(turn), np.sin(turn)])
    demand = P @ np.array([-np.sin(turn), np.cos(turn)])
    return demand, supply

def output_after(shock):
    # growth at an annual rate, summed to a level in %
    return np.cumsum((Phi @ shock)[:, 0])/4

# a zero today: costs do not touch output within the quarter
today = np.radians(-90)
# a zero for ever: the sum of all responses of output is nought
F = np.linalg.inv(np.eye(2) - model.coefs.sum(axis=0))
L = np.linalg.cholesky(F @ S @ F.T)
q = np.linalg.solve(P, np.linalg.solve(F, L))
ever = np.arctan2(q[1, 0], q[0, 0])
# signs: demand moves both the same way, supply opposite ways
arc = [a for a in np.radians(np.arange(-90, 90, 0.5))
       if min(*axes(a)[0], axes(a)[1][0], -axes(a)[1][1]) > -1e-9]

every = np.array([output_after(axes(a)[0]) for a in arc])
plt.figure(figsize=(6, 3.7))
plt.fill_between(range(H + 1), every.min(0), every.max(0),
                 color="C3", alpha=0.3)
plt.axhline(0, color="C3", lw=0.8)
i = np.argmin(np.abs(when - 2008.75))
print("                 output after 1, 5, 10 years   last of 2008")
for word, a, colour in [("zero today", today, "C2"),
                        ("zero for ever", ever, "C1")]:
    r = output_after(axes(a)[0])
    fall = np.linalg.solve(np.column_stack(axes(a)), u[i])
    plt.plot(r, color=colour)
    plt.text(H + 0.5, r[-1], word, color=colour, va="center")
    print(f"{word:14s} {r[4]:8.1f} {r[20]:6.1f} {r[40]:6.1f} %"
          f"      demand {fall[0]:+.1f}, supply {fall[1]:+.1f}")
falls = np.array([np.linalg.solve(np.column_stack(axes(a)), u[i])
                  for a in arc])
low, high = every.min(0), every.max(0)
print(f"signs, 5 years: {low[20]:.1f} to {high[20]:.1f} %")
print(f"signs, last of 2008: demand {falls[:, 0].min():+.1f} to "
      f"{falls[:, 0].max():+.1f}, supply {falls[:, 1].min():+.1f} to "
      f"{falls[:, 1].max():+.1f}")
plt.xlim(0, H + 14)
plt.xlabel("quarters after a demand shock")
plt.ylabel("level of output, %")
```

The shaded area is not a confidence band. It is what stays unknown when nothing is left to estimate, so a longer record would not narrow it. The bands of module 3 come on top.

Both lines agree about 2008, and so does the whole arc: demand fell. They disagree about whether a demand shock can lift output for good. One of them *assumes* that it cannot, and no test on these data can take that side for you.

```python check
assert round(output_after(axes(today)[0])[40], 1) == 0.8
assert abs(output_after(axes(ever)[0])[40]) < 0.05
assert falls[:, 0].max() < -1.5
```

=== codechallenge | var-identification-witness | Let a witness choose the angle
skills: var.external-instruments
minutes: 14
level: advanced

A simulated economy of output, prices and a policy rate, 400 quarters long, and you know the truth. A policy shock that raises the rate by one point lowers output by 0.67 and prices by 0.50, in the same quarter. The series `news` hears the policy shock through some noise and nothing else.

Compute the residuals `u` of a VAR with one lag. Then compute `column`, the response of the three series to one point of the rate by the witness. Compute `ordered`, the same by the order that puts the rate last. Finally compute `F`, the first-stage F of `news` for the residual of the rate, with a constant.

```python starter
import numpy as np

rng = np.random.default_rng(13)
A = np.array([[0.6, 0.0, -0.2], [0.1, 0.5, 0.0], [0.1, 0.1, 0.7]])
B = np.array([[1.0, 0.3, -0.4], [0.2, 0.8, -0.3], [0.3, 0.4, 0.6]])
T = 401
shocks = rng.normal(size=(T, 3))   # demand, costs, policy
y = np.zeros((T, 3))               # output, prices, rate
for t in range(1, T):
    y[t] = A @ y[t - 1] + B @ shocks[t]
news = (shocks[:, 2] + rng.normal(size=T))[1:]

X = np.column_stack([np.ones(T - 1), y[:-1]])
u = ...        # what the past does not explain, 400 rows
column = ...   # output, prices, rate; the last entry is 1
ordered = ...  # the same with the rate last in the order
F = ...
```

```python tests
right = y[1:] - X @ np.linalg.lstsq(X, y[1:], rcond=None)[0]
assert np.shape(u) == (400, 3), "one row a quarter, one column a series"
assert np.allclose(u, right), "u: y minus what X explains"
m = news - news.mean()
told = (right.T @ m)/(right[:, 2] @ m)
assert np.isclose(np.ravel(column)[2], 1), "divide by the rate's own entry"
assert np.allclose(column, told), "covariances with news, over the rate's"
assert np.allclose(ordered, [0, 0, 1]), "last in the order: others wait"
rate = right[:, 2] - right[:, 2].mean()
b = m @ rate/(m @ m)
e = rate - b*m
assert np.isclose(F, b*b*(m @ m)/(e @ e/398)), "a squared t with 398 free"
print("one point of the rate, in the same quarter:")
for name, w, o, tr in zip(["output", "prices"], column, ordered,
                          B[:, 2]/B[2, 2]):
    print(f"   {name}: witness {w:+.2f}, order {o:+.2f}, truth {tr:+.2f}")
print(f"The witness has a first-stage F of {F:.0f}.")
```

```python solution
import numpy as np

rng = np.random.default_rng(13)
A = np.array([[0.6, 0.0, -0.2], [0.1, 0.5, 0.0], [0.1, 0.1, 0.7]])
B = np.array([[1.0, 0.3, -0.4], [0.2, 0.8, -0.3], [0.3, 0.4, 0.6]])
T = 401
shocks = rng.normal(size=(T, 3))
y = np.zeros((T, 3))
for t in range(1, T):
    y[t] = A @ y[t - 1] + B @ shocks[t]
news = (shocks[:, 2] + rng.normal(size=T))[1:]

X = np.column_stack([np.ones(T - 1), y[:-1]])
u = y[1:] - X @ np.linalg.lstsq(X, y[1:], rcond=None)[0]
m = news - news.mean()
column = u.T @ m/(u[:, 2] @ m)
P = np.linalg.cholesky(u.T @ u)
ordered = P[:, 2]/P[2, 2]
b = m @ u[:, 2]/(m @ m)
e = u[:, 2] - b*m
F = b*b*(m @ m)/(e @ e/398)
```

hint: The residuals are `y[1:] - X @ np.linalg.lstsq(X, y[1:], rcond=None)[0]`.
hint: Take the mean out of `news`, multiply with each column of `u`, and divide by the result for the rate.
hint: The last column of `np.linalg.cholesky(u.T @ u)`, divided by its last entry, is the answer of the order.
success: The order had to say zero twice and was wrong twice. The witness knew nothing about output or prices and found both.

=== read | var-identification-prior | What a harmless prior smuggles in
skills: var.shock-identification
minutes: 10
level: advanced

Signs leave a whole set of angles. A set is awkward to print, so most software does something else. It draws angles at random, each as likely as the next, and keeps those with the right signs. Then it shows the middle of the draws with a band. "No angle is preferred" sounds like modesty. Is it?

Take a system before any data and before any signs. Ask how large a share of the first series' surprises belongs to one given shock. If every rotation is equally likely, here is the chance that the share is above 81 %.

| Series in the system | Chance that one shock makes more than 81 % |
|---|---|
| 2 | 29 % |
| 3 | 10 % |
| 6 | 0.6 % |

Now add three series that have nothing to do with your question. The modest prior changes its mind about your shock, from one in ten to one in 170. Nobody looked at any data.

::: statement What "every rotation is equally likely" says about a response
Let $Q$ be drawn uniformly from the rotations of $k$ dimensions. The response of the first series to a shock, in the same period and in units of its own surprise, is one entry $q$ of $Q$. For $-1 < q < 1$ its density is proportional to

$$
(1 - q^2)^{(k-3)/2}.
$$

With two series it piles up at −1 and 1. With three it is flat. With more it gathers around zero. The average share $q^2$ is $1/k$.
:::

::: proof A point on a sphere
A column of a uniform $Q$ is a point spread evenly over the unit sphere in $k$ dimensions. Take $k$ independent standard normals $g_1, \dots, g_k$ and divide by their length: no direction is special, so this is such a point. Its first entry has $q^2 = g_1^2/(g_1^2 + g_2^2 + \dots + g_k^2)$, one squared normal against $k - 1$ others. That ratio has a beta law with parameters $1/2$ and $(k-1)/2$, whose density at $s = q^2$ is proportional to $s^{-1/2}(1-s)^{(k-3)/2}$. Change from $s$ to $q$. The factor $s^{-1/2}$ cancels against $ds = 2q\,dq$, and the claim is left. The $k$ squares add up to one and are alike, so each has mean $1/k$.
:::

Usually a prior is a small matter, because the data overrule it. Not here. The likelihood does not depend on $Q$ at all. Given $\Sigma$, the band over the angles *is* the prior, cut to the signs. Draw ten thousand quarters more, and it shrinks to the shape of the prior on the set, never to a point. Baumeister and Hamilton worked out these hidden priors and showed that their influence does not vanish as the record grows [@baumeister2015].

## Both sides of the quarrel

Kilian and Murphy studied models of the oil market. Signs alone were not enough, they found, and the middle of the draws can mislead. Bounds on how fast supply reacts shrank the set to a few similar answers [@kilian2012]. The lesson of that camp: say what you know, and say it as a prior or a bound.

Arias, Rubio-Ramírez and Waggoner answered in 2025. The uniform prior on rotations is not flat for one response. But it is the only one that is flat for all responses *together*, and joint statements are what counts, they argue [@arias2025].

Both are right about the mathematics. What decides is what you print. A band for a single response leans on the hidden prior. The ends of the set do not. Giacomini and Kitagawa show how to report what holds for every prior on the angle [@giacomini2021].

::: pitfall Narrow is not precise
A band from 10,000 accepted draws can be narrow because the signs are informative. It can also be narrow because the system is large and the prior has gathered around zero. Run the same draws without data to see which. If the band hardly changes, the prior drew it.
:::

::: practice What a referee asks for now
- The ends of the identified set beside every band that rests on signs.
- The prior of the quantity you report, drawn before the data came in.
- Events. A story that has demand rising in the autumn of 2008 can be thrown out, and one such fact can sharpen the set a great deal [@antolin2018].
- Whether the shocks could be told apart by their shape. If they are independent and not normal, the angle is no longer free [@lanne2017]. If their variance changes over time, that can also fix it [@rigobon2003]. Both need more than uncorrelated shocks, and that has to be argued.
:::

```python check
import numpy as np
from scipy.stats import beta
told = {2: 0.29, 3: 0.10, 6: 0.006}
rng = np.random.default_rng(1)
for k, share in told.items():
    law = beta(0.5, (k - 1)/2)
    assert round(law.sf(0.81), 2 if k < 6 else 3) == share
    assert np.isclose(law.mean(), 1/k)
    g = rng.normal(size=(200000, k))
    q = g[:, 0]/np.sqrt((g*g).sum(1))
    assert abs((q*q > 0.81).mean() - law.sf(0.81)) < 0.004
    # the density in the statement, checked on a grid
    x = np.linspace(-0.95, 0.95, 39)
    f = law.pdf(x*x)*np.abs(x)
    keep = np.abs(x) > 1e-9
    ratio = f[keep]/(1 - x[keep]**2)**((k - 3)/2)
    assert np.allclose(ratio, ratio[0])
assert round(1/beta(0.5, 2.5).sf(0.81)) in range(165, 176)
```

=== quiz | var-identification-autumn | A quarter in the lower left
skills: var.shock-identification
minutes: 4
level: advanced

In one quarter output and prices both surprise downwards, strongly. Demand moves the two the same way, supply opposite ways, and nothing else is assumed. What can you say about that quarter?

- [x] Demand fell. Supply may have moved either way. :: No admissible story explains falls of both without a fall in demand.
- [ ] Nothing. The angle is not known. :: The angle is not known, but some readings are the same for every admissible one.
- [ ] Demand fell and supply rose, so that prices fell twice over. :: Demand fell at every admissible angle. Supply can have either sign.
- [ ] Demand and supply both fell, or output would have held up. :: Possible for some angles only.
hint: Can a supply shock alone push both downwards?
explain: Supply pushes output and prices apart. If both went down, demand must have pulled them there. How much of the fall in prices was good supply depends on the angle.

=== numeric | var-identification-ratio | What the witness says
skills: var.external-instruments
minutes: 3
level: advanced

A witness for policy shocks has a covariance with every surprise. It is 0.08 for the policy rate, −0.02 for output and −0.01 for prices. By how much does a policy shock that raises the rate by one point move output in the same quarter?

answer: −0.25
tol: 0.005
hint: Divide two covariances. The strength of the witness cancels.
explain: −0.02/0.08 = −0.25. The covariance with the rate is the first stage. If it were near zero, the ratio could be almost anything.

```python check
answer = -0.02/0.08
```

=== multi | var-identification-longer | Ten times the record
skills: var.shock-identification, var.external-instruments
minutes: 4
level: advanced

The record becomes ten times as long, and the economy stays the same. Which of these shrink towards a single number? Choose every one that does.

- [x] The band of a response under a fixed order of the series :: Only sampling error stands behind it, and that fades.
- [ ] The set of responses that obey sign restrictions :: Its ends are estimated better, but the set stays as wide as it is.
- [ ] The band over random rotations with the right signs :: It settles on the shape of the prior within the set.
- [x] The interval of a valid witness that is strongly tied to its shock :: More quarters mean more covariance to measure.
hint: Which of them would still be uncertain if $\Sigma$ were known exactly?
explain: Two kinds of ignorance look alike in a plot. One is about the numbers of the past and shrinks with data. The other is about the angle and does not.

=== case | var-identification-referee | "The puzzle is solved"
skills: var.shock-identification, var.external-instruments
minutes: 8
level: advanced

You referee a paper on monetary policy with five series. The policy shock is defined by its signs: the rate rises, and prices do not rise for four quarters. The authors draw rotations uniformly, keep 1,000 that obey, and write: "Prices fall after a tightening, so the price puzzle is solved. Output hardly reacts, and the band is narrow. Money is neutral even in the short run."

| Response to one tightening | Median | 68 % band |
|---|---|---|
| Prices after one quarter | −0.2 % | −0.3 to −0.1 |
| Prices after three years | −0.6 % | −1.1 to −0.2 |
| Output after one quarter | 0.0 % | −0.2 to 0.2 |
| Rotations drawn to keep 1,000 | 41,000 | |

step: The authors say that the price puzzle is solved. What do you answer?
- [ ] They are right: prices fall at once and go on falling. :: That prices do not rise in the first year was put in by hand.
- [x] What was put in as an assumption has come back as a finding. :: The fall in the first year was imposed. Only what was left free can surprise anybody.
- [ ] The band should be 95 % and not 68 %. :: A wider band around an assumption is still an assumption.
explain: Read a table of sign restrictions with two pens. One marks what was imposed, the other what was free. Here the first row is imposed, and rows two and three are free.

step: "Output hardly reacts, and the band is narrow." What do you ask for first?
- [ ] More draws, to make the band smoother. :: The band is what it is. A million draws would draw it more finely.
- [ ] A longer sample. Bands shrink with data. :: The width comes from the angle as well, and a longer record does not touch that part.
- [x] The same picture from the prior alone. :: With five series the uniform prior already gathers around zero. Then ask for the ends of the set.
explain: A narrow band around zero is what the prior says about any shock in a system of five series, before anybody has looked at data.

step: The ends of the set for output after one quarter are −0.9 and +0.8 %. What may the paper claim?
- [x] That these signs leave the effect on output open. :: That is honest. It also tells the next author what to look for: a witness or a bound.
- [ ] That money is neutral in the short run, as theory says. :: The set holds a deep recession and a boom.
- [ ] That a VAR cannot say anything about monetary policy. :: It says exactly how much the signs do not settle.
explain: Uhlig's own reading in such a case was that the effect is ambiguous. "We do not know" and "nothing happens" are two different sentences.
