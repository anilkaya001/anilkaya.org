---
course: var
module: var-irf-fevd
title: 3 · Impulse responses
summary: Following one surprise through the system, why its name depends on an order you choose, and how to split a forecast error.
---

=== read | var-irf-fevd-01 | A surprise never comes alone
skills: var.impulse-responses
minutes: 10
level: advanced
figure: var/shock

In the second quarter of 1980 American output grew by 8.2 points less than the past could explain. Inflation came in 5.1 points too low, and the bill rate 5.7 points. All three in one quarter. Which one did it?

That is the trouble with the question everybody asks: *what happens after a surprise in the interest rate?* The surprises of a VAR come together. In American data the rate's surprise has a correlation of 0.30 with that of growth and 0.35 with that of inflation. You have to say first what "a surprise in the rate, and nothing else" shall mean.

Two answers are common.

- **The bank sees the quarter.** It looks at output and prices before it sets the rate, and they feel the rate only from the next quarter on. Then the bank's own act is the part of the surprise that growth and inflation do not explain.
- **The bank moves first.** It sets the rate without looking, and the others may answer at once. Then the whole surprise is the bank's.

| After one point more in the rate | The bank sees the quarter | The bank moves first |
|---|---|---|
| Growth, same quarter | 0 | +1.2 |
| Growth, next quarter | +0.6 | +0.9 |
| Inflation, same quarter | 0 | +1.0 |
| Inflation, next quarter | +0.7 | +1.0 |

One set of regressions, two stories. In the first a rise in the rate leaves output alone for a quarter, by assumption. In the second it sets off a boom.

The picture tells the first story in an invented economy that obeys the textbook. Pull the rate up, and output sinks, and prices after it. American data do not obey, as the table says and the next lesson shows.

::: statement Impulse responses, and the order behind them
Let $y_t = c + A_1y_{t-1} + \dots + A_py_{t-p} + u_t$ with $\Var(u_t) = \Sigma$, which has an inverse. A surprise $u$ moves the series $h$ periods later by $\Phi_h u$, where $\Phi_0 = I$ and

$$ {#eq:phi}
\Phi_h = \sum_{l=1}^{\min(h,p)} A_l\,\Phi_{h-l}.
$$

Write $u_t = Pe_t$ with **shocks** $e_t$ that are uncorrelated and have variance one. This asks for $PP' = \Sigma$. The response to shock $j$ is then column $j$ of $\Phi_hP$.

Exactly one lower triangular $P$ with a positive diagonal does it, the **Cholesky factor** of $\Sigma$. It says that a shock does not move, in the same period, the series that stand before its own. Another order of the series gives another $P$, the same forecasts and the same likelihood.
:::

::: proof Four steps
**The road through time.** Raise $u_t$ by $u$ and leave later surprises alone. Then $y_t$ rises by $u$, and every later $y_{t+h}$ by $\sum_l A_l$ times what happened $l$ periods earlier. That is [eq:phi].

**An order is a chain of regressions.** Take the first surprise as it is. Regress the second on the first and keep the residual. Regress the third on the first two and keep the residual, and so on. The residuals are uncorrelated by construction. Divide each by its standard deviation and call them $e_t$. Read backwards, each surprise is a sum of its own shock and of those before it: $P$ is lower triangular, with those deviations on its diagonal.

**There is only one.** Let $R$ be another such matrix with $RR' = \Sigma$, and let $Q = R^{-1}P$. Then $Q$ is lower triangular with a positive diagonal, and $QQ' = I$. So $Q$ is the transpose of its own inverse, and that is upper triangular. What is lower and upper at once is diagonal. Its entries are positive and have the square one, so $Q = I$ and $P = R$.

**The data cannot choose.** The forecasts use only the $A_l$, and a normal likelihood uses only the $A_l$ and $\Sigma$. Every order gives $PP' = \Sigma$, so every order gives the same number.
:::

So the last place in the order means: *compare quarters in which growth and inflation surprised equally, and the rate did not.* It is an ordinary control, with all that [controls](/lab/ordinary-least-squares/#ols-controls-bad) can do and can break.

::: pitfall Three quarters carry half of it
In March 1980 the American government put controls on credit, and in July it lifted them [@schreft1990]. The rate's surprises in the three quarters from April on were −5.7, +2.9 and +2.9. Those three quarters, out of 198, make 53 % of all the co-movement between the surprises of growth and of the rate. Give each of them a dummy, and the boom of +1.2 becomes +0.8.

Look at the scatter of the surprises before you name them. A correlation of 0.30 can be a habit of the economy, or one spring.
:::

::: practice What to write, and what to show
- Write the order as a claim about people: "Output and prices do not feel the bill rate within the quarter, and the bank sees both."
- Show the other order beside it. If the surprises are nearly uncorrelated, the two agree, and the order does not matter.
- Give the size of the shock in words a reader can use: one point, not one standard deviation.
- Responses in the same quarter depend on $\Sigma$. When calm and wild times alternate, draw their bands from whole runs of surprises. Shuffling single quarters or flipping signs gets them wrong [@bruggemann2016].
- A 90 % band keeps its promise at each quarter by itself. A sentence about the whole path needs a [wider one](/lab/difference-in-differences/#did-event-study-02).
:::

Is there more than an order to choose from? There is. [Module 5](/lab/vector-autoregression/#var-identification-cloud) shows how many stories fit the same data.

```python check
import numpy as np
import statsmodels.api as sm
d = sm.datasets.macrodata.load_pandas().data
y = np.column_stack([400*np.log(d["realgdp"]).diff(),
                     400*np.log(d["cpi"]).diff(), d["tbilrate"]])[1:]
when = (d["year"] + (d["quarter"] - 1)/4).to_numpy()[5:]
spring = np.isin(when, [1980.25, 1980.5, 1980.75])
def surprises(extra=None):
    T = len(y)
    X = np.column_stack([np.ones(T - 4)]
                        + [y[4 - l:T - l] for l in range(1, 5)])
    if extra is not None:
        X = np.column_stack([X, extra])
    B = np.linalg.lstsq(X, y[4:], rcond=None)[0]
    return B, y[4:] - X @ B
B, u = surprises()
assert len(u) == 198
assert list(np.round(u[when == 1980.25][0], 1)) == [-8.2, -5.1, -5.7]
assert list(np.round(u[spring, 2], 1)) == [-5.7, 2.9, 2.9]
assert list(np.round(np.corrcoef(u.T)[2, :2], 2)) == [0.30, 0.35]
S = u.T @ u
P = np.linalg.cholesky(S)
last, first = P[:, 2]/P[2, 2], S[:, 2]/S[2, 2]
nextq = [B[1:4].T @ s for s in (last, first)]
assert list(np.round(first[:2], 1)) == [1.2, 1.0]
assert list(np.round(nextq[0][:2], 1)) == [0.6, 0.7]
assert list(np.round(nextq[1][:2], 1)) == [0.9, 1.0]
both = u[:, 0]*u[:, 2]
assert round(100*both[spring].sum()/both.sum()) == 53
_, v = surprises(np.eye(198)[:, spring])
assert round((v[:, 0] @ v[:, 2])/(v[:, 2] @ v[:, 2]), 1) == 0.8
```

=== code | var-irf-fevd-02 | One jump of the rate, told twice
skills: var.impulse-responses
minutes: 12
level: advanced

The bill rate rises by one point more than the past explains. Here are growth and inflation over the next three years under both orders, with bands that hold 90 % of the answers from rebuilt records.

The textbook says that higher rates cool prices. The table above has them rise at first, under both orders. Before you run it, guess how many quarters pass until inflation is back below zero.

```python
import numpy as np
import matplotlib.pyplot as plt
import statsmodels.api as sm

d = sm.datasets.macrodata.load_pandas().data
when = (d["year"] + (d["quarter"] - 1)/4).to_numpy()[1:]
y = np.column_stack([400*np.log(d["realgdp"]).diff(),
                     400*np.log(d["cpi"]).diff(),
                     d["tbilrate"]])[1:]
# these years; then try when < 1979.75, and when >= 1984
y = y[when >= 1959]
T, k, p, H, draws, run = len(y), 3, 4, 12, 300, 8
rng = np.random.default_rng(1)

# z holds many records at once: record, quarter, series
def fit(z):
    X = np.concatenate([np.ones((len(z), T - p, 1))] + [
        z[:, p - l:T - l] for l in range(1, p + 1)], axis=2)
    Y, Xt = z[:, p:], X.transpose(0, 2, 1)
    B = np.linalg.solve(Xt @ X, Xt @ Y)
    return B, Y - X @ B

def responses(B, u, first):
    # what one point of the rate brings, in the same quarter ...
    S = u.transpose(0, 2, 1) @ u
    P = S if first else np.linalg.cholesky(S)
    path = [P[:, :, 2]/P[:, 2, 2][:, None]]
    # ... and in the quarters after it
    for h in range(1, H + 1):
        path.append(sum(
            np.einsum("rij,ri->rj", B[:, 1+k*(l-1):1+k*l], path[h-l])
            for l in range(1, min(h, p) + 1)))
    return np.array(path)

B, u = fit(y[None])
# rebuild the record from runs of eight quarters of surprises,
# so that calm and wild times stay together
n = T - p
start = rng.integers(0, n - run + 1, size=(draws, n//run + 1))
pick = (start[:, :, None] + np.arange(run)).reshape(draws, -1)[:, :n]
new = u[0][pick] - u[0].mean(0)
z = np.repeat(y[None], draws, axis=0)
for t in range(p, T):
    x = np.concatenate([z[:, t - l] for l in range(1, p + 1)], axis=1)
    z[:, t] = B[0, 0] + x @ B[0, 1:] + new[:, t - p]
B_new, u_new = fit(z)

print("              now   next quarter (90 %)")
fig, axes = plt.subplots(1, 2, figsize=(6, 3.7), sharey=True)
for first, colour in [(False, "C1"), (True, "C2")]:
    word = "rate first" if first else "rate last"
    print(word)
    r = responses(B, u, first)[:, 0]
    low, high = np.quantile(responses(B_new, u_new, first),
                            [0.05, 0.95], axis=1)
    for j, name in enumerate(["growth", "inflation"]):
        axes[j].fill_between(range(H + 1), low[:, j], high[:, j],
                             color=colour, alpha=0.18)
        axes[j].plot(r[:, j], color=colour, label=word)
        axes[j].set_title(name)
        axes[j].set_xlabel("quarters later")
        print(f"  {name:10s}{r[0, j]:+5.1f}   {r[1, j]:+.1f} "
              f"({low[1, j]:.1f} to {high[1, j]:.1f})")
for a in axes:
    a.axhline(0, color="C3", lw=0.8)
    a.set_xticks(range(0, H + 1, 4))
axes[0].set_ylabel("points, at an annual rate")
axes[1].legend(loc="upper right")
```

Neither order agrees with the textbook. Inflation goes *up* after the rate goes up, and the band of the next quarter lies above zero. In three years neither line comes back below it.

That last sentence hangs on the four lags. With six, the line for the rate last is below zero after two years. The rise at the start does not hang on them. Sims met the same pattern in several countries in 1992 and called it hard to square with an effective monetary policy [@sims1992]. It is known as the **price puzzle**.

Three explanations are alive.

- **A column is missing.** The bank may have seen inflation coming and raised the rate, and the VAR has no column for what it saw. Castelnuovo and Surico find the puzzle only in years when policy answered inflation weakly. They trace it to a series that the VAR leaves out: the inflation that people expect [@castelnuovo2010].
- **It is arithmetic.** Until 1983 the American price index counted mortgage interest as a price, with 8.7 % of the weight at the end of 1979. In the first half of 1980 the index rose at 15.9 % a year, and at 12.8 % without that line [@blinder1980]. A higher rate *was* inflation. Blinder suspected that even the credit controls of that spring were an answer to the inflated number.
- **Interest is a cost.** Firms borrow to pay wages and stocks. Barth and Ramey find industries in which prices rise against wages after a tightening, more so before 1979 [@barth2001].

Now change the line that picks the years. Before the last quarter of 1979 one point brings 1.9 points of inflation in the next quarter. From 1984 on it brings −0.4, with a band around zero. Does that settle it? No, because that change suits all three explanations. **A puzzle that goes away has not told you why.**

```python check
assert first and list(np.round(r[1, :2], 1)) == [0.9, 1.0]
for order in (False, True):  # three years above zero, with four lags
    assert (responses(B, u, order)[1:, 0, 1] > 0).all()
for p in (2, 6, 8, 4):  # the rise at the start with any, the rest not
    line = responses(*fit(y[None]), False)[1:, 0, 1]
    assert line[0] > 0.5 and (p < 6 or np.argmax(line < 0) == 7)
at = responses(B, u, False)[1, 0]
low, high = np.quantile(responses(B_new, u_new, False)[1, :, 1],
                        [0.05, 0.95])
assert round(at[1], 1) == 0.7 and low > 0
full = np.column_stack([400*np.log(d["realgdp"]).diff(),
                        400*np.log(d["cpi"]).diff(),
                        d["tbilrate"]])[1:]
for years, told in [(when < 1979.75, 1.9), (when >= 1984, -0.4)]:
    y = full[years]
    T = len(y)
    assert round(responses(*fit(y[None]), False)[1, 0, 1], 1) == told
```

=== code | var-irf-fevd-03 | Whose surprises make the error?
skills: var.forecast-error-variance
minutes: 10
level: advanced

How much of the uncertainty about inflation comes from the interest rate? A VAR has an answer. Its forecast error $h$ quarters ahead is a sum of the shocks that arrive in between. They are uncorrelated, so the variance splits into shares.

::: statement The variance decomposition
Let $\theta_{ij,s}$ be the response of series $i$ to shock $j$ after $s$ periods, the entry of $\Phi_sP$. The share of shock $j$ in the error of a forecast of series $i$, made $h$ periods ahead, is

$$
\frac{\sum_{s<h}\theta_{ij,s}^2}{\sum_{m}\sum_{s<h}\theta_{im,s}^2}.
$$

The shares of all shocks add up to one. They depend on $P$, and so on the order.
:::

The picture shows the rate's share in the forecast error of inflation under both orders. Guess the two numbers for a forecast two years ahead.

```python
import numpy as np
import matplotlib.pyplot as plt
import statsmodels.api as sm
from statsmodels.tsa.api import VAR

d = sm.datasets.macrodata.load_pandas().data
names = ["growth", "inflation", "rate"]
y = np.column_stack([400*np.log(d["realgdp"]).diff(),
                     400*np.log(d["cpi"]).diff(),
                     d["tbilrate"]])[1:]
H = 20

def shares(order):
    m = VAR(y[:, order]).fit(4)
    theta = m.orth_ma_rep(H - 1)  # quarter, series, shock
    upto = np.cumsum(theta**2, axis=0)
    split = upto/upto.sum(axis=2, keepdims=True)
    # put series and shocks back into the order of `names`
    back = np.argsort(order)
    library = m.fevd(H).decomp.transpose(1, 0, 2)
    assert np.allclose(split, library)
    return split[:, back][:, :, back]

print("errors two years ahead, in % by shock")
plt.figure(figsize=(6, 3.7))
for order, word, colour in [([0, 1, 2], "rate last", "C1"),
                            ([2, 0, 1], "rate first", "C2")]:
    s = shares(order)
    plt.plot(range(1, H + 1), 100*s[:, 1, 2], color=colour)
    plt.text(H + 0.3, 100*s[-1, 1, 2], word, color=colour, va="center")
    print(f"{word:12s}" + "".join(f"{n:>10s}" for n in names))
    for i, name in enumerate(names):
        print(f"  {name:10s}"
              + "".join(f"{100*v:10.0f}" for v in s[7, i]))
plt.xlim(1, H + 4)
plt.xticks([1, 4, 8, 12, 16, 20])
plt.ylim(0, 50)
plt.xlabel("quarters ahead")
plt.ylabel("the rate's share in inflation's error, %")
```

Five per cent or twenty-eight, from the same regressions. Rebuilt records spread them further, from 1 to 14 and from 12 to 37.

And even a share that everybody believed would not say how much interest rates matter. It counts *surprises* only. Suppose that a central bank answers inflation so well and so predictably that it never surprises anybody. Its share is zero, and it has done everything.

::: pitfall Responses that need no order
Some software offers *generalised* responses, which do not depend on the order [@pesaran1998]. They answer a forecaster's question. You hear that one series came in a point too high, and nobody says why. How do you revise the others? By all that usually comes along, as if that series stood *first*.

So a plot of three series uses three orders at once. As stories about causes they cannot all be true, and the shares give it away. For inflation two years ahead they are 8, 91 and 28 %, which is more than there is. Popular tables of *spillovers* between markets divide every row by its sum, so that it adds up again [@diebold2012]. That mends the sum and not the story.
:::

```python check
last, first = shares([0, 1, 2]), shares([2, 0, 1])
assert round(100*last[7, 1, 2]) == 5
assert round(100*first[7, 1, 2]) == 28
assert np.allclose(first.sum(2), 1)
# responses that need no order: each series stands first once
alone = [shares(o)[7, 1, o[0]] for o in ([0, 1, 2], [1, 0, 2], [2, 0, 1])]
assert [round(100*a) for a in alone] == [8, 91, 28]
m = VAR(y).fit(4)
S, Phi = np.asarray(m.sigma_u), m.ma_rep(7)
usual = (Phi @ S/np.sqrt(np.diag(S)))**2
error = (Phi @ S @ Phi.transpose(0, 2, 1)).sum(0)[1, 1]
assert np.allclose(usual[:, 1].sum(0)/error, alone)
# records rebuilt from runs of eight quarters of surprises
T, k, p, R = len(y), 3, 4, 1500
def fit(z):
    X = np.concatenate([np.ones((len(z), T - p, 1))] + [
        z[:, p - l:T - l] for l in range(1, p + 1)], axis=2)
    Xt = X.transpose(0, 2, 1)
    B = np.linalg.solve(Xt @ X, Xt @ z[:, p:])
    return B, z[:, p:] - X @ B
B, u = fit(y[None])
rng, n = np.random.default_rng(1), T - p
start = rng.integers(0, n - 7, size=(R, n//8 + 1))
pick = (start[:, :, None] + np.arange(8)).reshape(R, -1)[:, :n]
z = np.repeat(y[None], R, axis=0)
for t in range(p, T):
    x = np.concatenate([z[:, t - l] for l in range(1, p + 1)], axis=1)
    z[:, t] = B[0, 0] + x @ B[0, 1:] + (u[0] - u[0].mean(0))[pick[:, t-p]]
def part(order, H=8):  # the rate's share in the error of inflation
    B, u = fit(z[:, :, order])
    Phi = [np.tile(np.eye(k), (R, 1, 1))]
    for h in range(1, H):
        Phi.append(sum(B[:, 1+k*(l-1):1+k*l].transpose(0, 2, 1) @ Phi[h-l]
                       for l in range(1, min(h, p) + 1)))
    P = np.linalg.cholesky(u.transpose(0, 2, 1) @ u)
    s = (np.array([F @ P for F in Phi])**2).sum(0)
    i, j = order.index(1), order.index(2)
    return np.quantile(100*s[:, i, j]/s[:, i].sum(1), [0.05, 0.95])
assert np.all(np.abs(part([0, 1, 2]) - [1, 14]) < 1.6), part([0, 1, 2])
assert np.all(np.abs(part([2, 0, 1]) - [12, 37]) < 1.6), part([2, 0, 1])
```

=== interactive | var-irf-fevd-04 | When does the order matter?
skills: var.impulse-responses
minutes: 6
level: advanced
param: rho | Correlation of the two surprises | −0.9 to 0.9 by 0.1 | 0.5
param: spill | What the rate says to prices a quarter later | −0.6 to 0.6 by 0.1 | 0.3
param: keep | What prices keep of themselves | 0 to 0.9 by 0.1 | 0.6

Two series, a rate and prices, and this time the system is known. The rate jumps by one point. One line puts the rate last, the other puts it first.

Bring the correlation to zero and watch the lines. Then give it back, and find a setting in which one order says that prices rise and the other says that they fall.

```python
import numpy as np
import matplotlib.pyplot as plt

rho, spill, keep, H = {{rho}}, {{spill}}, {{keep}}, 16
A = np.array([[0.8, 0.0], [spill, keep]])

def path(start):
    out = [np.array(start)]
    for _ in range(H):
        out.append(A @ out[-1])
    return np.array(out)[:, 1]

# rate last: prices are not allowed to move in the same quarter
last = path([1.0, 0.0])
# rate first: prices bring along what usually comes with the rate
first = path([1.0, rho])
# prices on their own, after a surprise of size rho
alone = rho*path([0.0, 1.0])
assert np.allclose(first - last, alone)

plt.figure(figsize=(6, 3.7))
plt.axhline(0, color="C3", lw=0.8)
plt.fill_between(range(H + 1), last, first, color="C3", alpha=0.25)
plt.plot(last, color="C1", label="rate last")
plt.plot(first, color="C2", label="rate first")
plt.xticks(range(0, H + 1, 4))
plt.xlabel("quarters after the jump of the rate")
plt.ylabel("response of prices")
plt.legend()
apart = np.abs(first - last)
print("the orders differ by")
print(f"  {apart[0]:.2f} in the same quarter")
print(f"  {apart[4]:.2f} a year later")
if last[1:].min() < -0.02 and first.max() > 0.02:
    print("one order says up, the other says down")
```

The shaded gap is the correlation times what a surprise in prices does on its own. No correlation, no gap. And the gap fades with the memory of prices, not with the memory of the rate.

=== quiz | var-irf-fevd-05 | The alphabet as a theory
skills: var.impulse-responses
minutes: 3
level: advanced

A student reads a file whose columns stand in alphabetical order: bill rate, output, prices. They call `orth_irfs` and plot what follows a shock to the bill rate. What have they assumed?

- [ ] Nothing. Orthogonal responses do not depend on the order of the columns. :: They do, because the Cholesky factor is built from the first column to the last.
- [x] That the bill rate does not react to output and prices within the quarter. :: Standing first, its whole surprise counts as its own.
- [ ] That output and prices do not react to the bill rate within the quarter. :: That is what the last place would assume.
- [ ] That the three surprises are uncorrelated. :: Then no order would be needed. The method starts from surprises that are correlated.
hint: Whose shocks can move the first series within the quarter?
explain: The file made an economic claim, and nobody noticed. An order is an assumption about who moves first, so write it down.

=== quiz | var-irf-fevd-06 | A share of what?
skills: var.forecast-error-variance
minutes: 4
level: advanced

A bank's report says: "Shocks to the policy rate explain 5 % of the forecast error of inflation two years ahead. So monetary policy hardly matters for inflation." What is wrong?

- [ ] Nothing. Five per cent is a small share of anything. :: It is a small share of the surprises, not of inflation.
- [ ] The share should be read one quarter ahead, where the data are more precise. :: Another horizon changes the number and not what it measures.
- [ ] The shares of all shocks add up to more than one. :: With uncorrelated shocks they add up to exactly one.
- [x] The share counts what policy did by surprise, and not its regular answers. :: A bank that keeps inflation steady by a known rule has a share near zero.
hint: Where in the system does a predictable answer to inflation stand?
explain: The rule by which the bank answers sits in the coefficients. The decomposition speaks about shocks only, and only under the order that was chosen.

=== quiz | var-irf-fevd-07 | The puzzle goes away
skills: var.impulse-responses
minutes: 4
level: advanced

In a VAR for the years 1960 to 1979 prices rise after a rise in the rate. The authors add an index of commodity prices, prices now fall, and they write: "The shock is now correctly identified." What do you answer?

- [x] The right sign does not prove the right shock. :: The answer hangs on what is in the system. Other columns, other years or another price index can turn the sign as well.
- [ ] Agreed. The response has the sign that theory asks for. :: Then the sign was the test and cannot also be the finding.
- [ ] Commodity prices cause inflation, so they had to be included. :: They may only signal what the bank already knew. The authors' step needs no causal claim.
- [ ] One should never add a variable after seeing a result. :: Adding it can be right. What is wrong is to stop as soon as the answer pleases.
hint: How many other changes to the system would have had the same effect?
explain: The new column may hold what the bank knew, or it may stand in for something else. A response that looks right after a search is weaker evidence than one that was right at first.

=== truefalse | var-irf-fevd-08 | Let the likelihood decide
skills: var.impulse-responses
minutes: 2
level: advanced

Two orders of the same three columns give different responses. The order whose model has the higher likelihood is the better one.

answer: false
hint: What does the likelihood of a VAR depend on?
explain: It depends on the coefficients and on $\Sigma$, and both orders share them. The two likelihoods are the same to the last digit. Only knowledge about who moves first can choose.
