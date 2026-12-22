=== skill | madeup.mean | What a mean says
practice: Report the mean beside its standard error and the number of observations.
diagnostic: the histogram of the raw observations
risk: one far observation that moves the mean by itself
after: ols.least-squares-geometry

--- v1
A shop sold 3, 4, 5 and 88 loaves on four days. What do you report first?

- [ ] The mean of 25 loaves, because it uses every day. :: No day was near 25: the mean is one day's work.
- [x] The four numbers, and then the median of 4.5. :: Four numbers fit in a line, and the median is a day that could happen.
- [ ] The standard error, because the mean is unbiased. :: Unbiased is about many samples, and you have one.
hint: Which day looks like 25?
explain: With $n = 4$ the data are shorter than any summary of them.

--- v2
The output reads `mean 25.0  se 21.0`. What does the pair tell you?

- [x] The mean is hardly measured at all. :: One standard error is nearly as large as the mean.
- [ ] The mean is 25, give or take 1. :: That would need an error of about 1.
- [ ] The days are alike. :: Alike days have a small spread, and so a small error.
hint: Divide the first number by the second.
explain: The ratio is $25/21 \approx 1.2$, far from convincing.

--- v3
Someone drops the day with 88 loaves and reports a mean of 4. What is wrong?

- [ ] Nothing: the day was an outlier. :: Being far away is no reason; a mistake in the record would be one.
- [ ] They should have doubled the sample first. :: More days help, but they do not excuse the deletion.
- [x] They removed the day because of its value and did not say so. :: A rule that looks at the outcome changes what the mean is a mean of.
hint: Would they have dropped a day with 4 loaves?
explain: A deletion that depends on $y$ changes the question.

=== skill | madeup.spread | What a spread says
practice: Divide the standard deviation by the square root of the sample size.
diagnostic: the standard error at half the sample size
risk: reading a small standard error as small variation between people

--- v1
You have 100 heights with a standard deviation of 7 cm. What is the standard error of the mean?

- [ ] 7 cm, the spread of the heights. :: That is how people differ, not how far the mean may be off.
- [x] 0.7 cm. :: It is $7/\sqrt{100}$.
- [ ] 0.07 cm. :: That divides by 100 and not by its square root.
hint: The error of a mean falls with the square root of the count.
explain: $\se = s/\sqrt{n}$ with $s = 7$ and $n = 100$.

--- v2
A table gives `n 400  se 0.5` for a mean. How large is the spread of the observations?

- [ ] 0.5 :: That is the error of the mean.
- [ ] 200 :: That multiplies by the count and not by its square root.
- [x] 10 :: Turn the formula round: $0.5 \cdot \sqrt{400} = 10$.
hint: Turn $s/\sqrt{n}$ round.
explain: The spread is the error times the square root of the count.

--- v3
A report says "people hardly differ, the standard error is only 0.1". What is the mistake?

- [x] It reads the error of the mean as the spread of the people. :: With enough people the error is tiny and the people still differ.
- [ ] The error should be squared first. :: Squaring gives a variance and the same confusion.
- [ ] Nothing, a small error means similar people. :: A sample of a million differing people has a tiny error too.
hint: What happens to the error when the sample grows?
explain: The error shrinks with $n$, the spread of the people does not.
