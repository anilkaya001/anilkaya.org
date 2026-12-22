---
course: madeup
module: madeup-mean
title: 1 · The mean
summary: What one number says about many, and what it hides.
---

=== read | madeup-mean-idea | One number for many people
skills: madeup.mean
minutes: 7
level: core
figure: madeup/balance

A shop writes down how many loaves it sold on four days: 3, 4, 5 and 88. The mean is 25. On which day did it sell 25?

On none. A **mean** is the balance point of the numbers, and a balance point can lie where nothing stands. Three small days pull it down, one great day pulls it up, and it comes to rest between them.

## Where it comes from

Choose one number $m$ to stand for all the days, and pay for every miss by its square. The mean is the number that pays least.

| Stand-in | Cost of the misses |
|---:|---:|
| 4.5 | 6,976 |
| 25 | 5,294 |
| 88 | 21,170 |

::: statement The mean pays least
For any numbers $y_1, \dots, y_n$ the sum of squared misses

$$ {#eq:cost}
Q(m) = \sum_{i=1}^{n} (y_i - m)^2
$$

is smallest at $\bar y = \frac{1}{n}\sum_{i=1}^{n} y_i$, and nowhere else.
:::

::: proof Why it is the mean
Write $y_i - m = (y_i - \bar y) + (\bar y - m)$ and square. The cross terms add to zero, because the distances to the mean do. So [eq:cost] becomes

$$
Q(m) = \sum_{i=1}^{n} (y_i - \bar y)^2 + n(\bar y - m)^2 .
$$

The first part does not depend on $m$. The second is zero at $m = \bar y$ and positive everywhere else.
:::

::: pitfall One day can carry the mean
Leave out the last day and the mean falls from 25 to 4. When one observation moves the answer that far, say so before anything else.
:::

::: practice What to write
Show the numbers when there are few. Give the mean with its standard error when there are many [@student1908]. The course on [least squares](/lab/ordinary-least-squares/#ols-line-01) starts from the same cost.
:::

=== interactive | madeup-mean-dial | Move the last day
skills: madeup.mean
minutes: 5
level: core
param: last | Loaves on the last day | 5 to 95 by 5 | 85

Three days sold 3, 4 and 5 loaves. Before you move the last one, guess how far the mean follows.

```python
import numpy as np
import matplotlib.pyplot as plt

y = np.array([3.0, 4.0, 5.0, {{last}}])
plt.figure(figsize=(6, 2.6))
plt.plot(y, np.zeros(4), "o")
plt.axvline(y.mean(), color="C1")
plt.xlabel("Loaves in a day")
plt.yticks([])
print(f"mean {y.mean():.2f}   median {np.median(y):.2f}")
```

The mean moves a quarter of the way with the last day. The median does not move at all.

=== code | madeup-mean-code | The error of a mean, by hand
skills: madeup.mean, madeup.spread
minutes: 8

Two hundred simulated days, with a true mean of 20 loaves. What will the first line print, to the nearest loaf?

```python
import numpy as np

rng = np.random.default_rng(4)
y = rng.normal(loc=20.0, scale=6.0, size=200)
se = y.std(ddof=1) / np.sqrt(len(y))
print(f"mean {y.mean():.2f}")
print(f"se   {se:.2f}")
```

```python check
assert abs(y.mean() - 20) < 3 * se
```

=== codechallenge | madeup-mean-challenge | Write the standard error yourself
skills: madeup.spread
minutes: 12

Compute the mean and its standard error for the four days, with NumPy alone.

```python starter
import numpy as np

y = np.array([3.0, 4.0, 5.0, 88.0])
mean = ...
se = ...
```

```python tests
assert np.isclose(mean, 25.0), "the mean of the four days is 25"
assert np.isclose(se, 21.0040, atol=1e-3), "divide by the root of n"
print(f"The mean is {mean:.0f}, and its error is {se:.0f}.")
```

```python solution
import numpy as np

y = np.array([3.0, 4.0, 5.0, 88.0])
mean = y.mean()
se = y.std(ddof=1) / np.sqrt(len(y))
```

hint: The mean is `y.mean()`.
hint: Use `y.std(ddof=1)`, which divides by $n - 1$.
success: A mean of 25 with an error of 21 has hardly been measured.

=== quiz | madeup-mean-quiz | Which number moved?
skills: madeup.mean
minutes: 3

The last day was written down wrongly: it was 8 loaves and not 88. What happens to $\bar y$?

- [ ] It stays at 25, because three days did not change. :: The mean uses every day, and one of them changed.
- [x] It falls to 5. :: The sum falls by 80, and $80/4 = 20$.
- [ ] It falls to 4.5, the median. :: The median was 4.5 before and after.
hint: How much does the sum change?
explain: Each observation moves the mean by its own change over $n$.
