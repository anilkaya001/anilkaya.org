---
course: madeup
module: madeup-spread
title: 2 · The spread
summary: How far a mean may be off, and why more days help slowly.
---

=== read | madeup-spread-idea | Four times the work for half the error
skills: madeup.spread
minutes: 6
level: applied

Ask 100 people for their height and the mean may be off by 0.7 cm. How many must you ask to halve that?

Not 200. The error of a mean falls with the square root of the count, so half the error takes four times the people. The table keeps the spread at 7 cm.

| People | Standard error |
|---:|---:|
| 100 | 0.70 cm |
| 200 | 0.49 cm |
| 400 | 0.35 cm |

::: statement The standard error of a mean
Let $y_1, \dots, y_n$ be independent with the same variance $\sigma^2$. Then

$$
\Var(\bar y) = \frac{\sigma^2}{n}, \qquad \se(\bar y) = \frac{\sigma}{\sqrt{n}} .
$$
:::

::: proof Why the root appears
Variances of independent numbers add, so the sum has variance $n\sigma^2$. Dividing the sum by $n$ divides its variance by $n^2$. What is left is $\sigma^2/n$, and its root is the error.
:::

::: example A mean of heights
With $\sigma = 7$ and $n = 100$ the error is $7/10 = 0.7$ cm. The interval of 95 % reaches 1.4 cm to each side.
:::

::: aside Who found it
For many days the shape no longer matters:

$$
\sqrt{n}\,(\bar y - \mu) \dto \N(0, \sigma^2), \qquad \underbrace{\bar y - \mu}_{\text{the miss}} \pto 0 .
$$

Student worked at a brewery and had only a few batches at a time. His paper is about what happens when $n$ is small and $\sigma$ must be guessed [@student1908].
:::

=== numeric | madeup-spread-numeric | Turn the formula round
skills: madeup.spread
minutes: 4

A mean of 400 heights has a standard error of 0.35 cm. What is the standard deviation of the heights, in centimetres?

answer: 7
tol: 0.05
unit: cm
hint: Multiply by the square root of the count.
explain: $\sigma = \se \cdot \sqrt{n} = 0.35 \cdot 20 = 7$.

```python check
answer = 0.35 * 400 ** 0.5
```

=== truefalse | madeup-spread-truth | People and means
skills: madeup.spread
minutes: 2

With a million people the standard error is tiny, so the people are nearly alike.

answer: false
hint: Which of the two shrinks when you ask more people?
explain: The error of the mean shrinks. The people differ as much as before.

=== fillblank | madeup-spread-blank | Name the thing
skills: madeup.spread
minutes: 2

The standard deviation of an estimate over many samples is called its ___.

accept: standard error | the standard error | sampling error
hint: Two words, and the first is "standard".
explain: A standard error is a standard deviation, of the estimate and not of the people.

=== multi | madeup-spread-multi | What makes the error smaller?
skills: madeup.spread
minutes: 4

Pick every change that makes the standard error of a mean smaller.

- [x] Asking more people. :: The error falls with the square root of the count.
- [ ] Rounding the heights to whole centimetres. :: Rounding adds a little noise and removes none.
- [x] Measuring each height twice and taking the average. :: Part of the spread is the ruler, and averaging takes some of it out.
- [ ] Reporting more decimals. :: Decimals change the print and not the estimate.
hint: Two of them change the data, two change only how it looks.
explain: Only more people or less noise make $\sigma/\sqrt{n}$ smaller.

=== match | madeup-spread-match | Four symbols
skills: madeup.mean, madeup.spread
minutes: 4

Join every symbol to what it stands for.

$\bar y$ => the balance point of the observations
$\sigma$ => how much people differ
$\sigma/\sqrt{n}$ => how far the mean may be off
$n$ => how many people were asked

=== case | madeup-spread-case | A headline about bread
skills: madeup.mean, madeup.spread
minutes: 8
level: applied

A paper writes that loaves grew heavier. It weighed 25 loaves in each of two years.

| Year | Mean weight | Standard deviation |
|---|---:|---:|
| 1 | 502 g | 15 g |
| 2 | 506 g | 15 g |

step: What is the standard error of one year's mean?
- [ ] 15 g :: That is how loaves differ.
- [x] 3 g :: It is $15/\sqrt{25}$.
- [ ] 0.6 g :: That divides by 25 and not by its root.
explain: Twenty-five loaves give a root of 5.

step: The difference is 4 g. How sure is the headline?
- [x] Not sure: the error of the difference is about 4.2 g. :: It is $\sqrt{3^2 + 3^2}$, larger than the difference.
- [ ] Sure: 4 g is more than one standard error of 3 g. :: One error of one year is not the error of a difference.
- [ ] Sure: loaves were weighed in both years. :: Weighing twice is needed, and it is not enough.
explain: A difference of two means carries the noise of both.
