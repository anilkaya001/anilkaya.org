=== skill | foundations.probability-models | Probability models
practice: Write down every case with its weight, as counts of people where you can, and only then ask for a share.
diagnostic: the whole that each percentage is a share of, and whether the weights add up to 1
risk: the share of the ill who test positive, read as the share of the positive who are ill

--- v1
A filter finds 95 % of fraudulent claims and flags 5 % of honest ones. One claim in 100 is a fraud. A claim is flagged. What do you do before you accuse anybody?

- [ ] Rely on the flag: the filter is right in 95 % of cases. :: It flags 95 % of the frauds. Of the claims that it flags, most are honest.
- [ ] Reject the filter: it is wrong too often. :: It raises the chance of fraud from 1 % to 16 %. That is worth having.
- [x] Follow 10,000 claims through it and count the flags. :: It takes a minute, and it shows that one flag in six is a fraud: a reason to look, not to accuse.
- [ ] Toss a coin, because both errors have the same rate. :: Both are 5 %, but there are 99 honest claims for each fraud.
hint: How many of 9,900 honest claims are flagged?
explain: 95 frauds and 495 honest claims are flagged. The rare case stays rare, even after a good test.

--- v2
Two hospitals report the share of patients who die after an operation: A 3 %, B 2 %. For patients in good condition A has 0.6 % and B 1 %. For patients in poor condition A has 3.8 % and B 4 %. What do you look at?

- [ ] The arithmetic: nobody can win both groups and lose the total :: It can happen. Nothing is wrong with these figures.
- [ ] The total, which is the only figure that holds all patients :: It holds them in different proportions, and that is the trouble.
- [ ] The number of operations :: It decides how sure the figures are, not why they turn round.
- [x] The share of patients in poor condition :: A treats many more of them. The totals mix two different crowds.
hint: Of whom is 3 % a share, and of whom 2 %?
explain: A share in the total depends on who is in it. Compare like with like, or weight both hospitals with the same crowd.

--- v3
"Ninety per cent of lottery winners had bought their ticket on a Friday, so buy yours on a Friday." What is wrong?

- [ ] The sample of winners is too small. :: Even with every winner in history the step would be wrong.
- [x] The condition is turned round. :: The share of winners who bought on a Friday is not the chance of winning on a Friday.
- [ ] The ninety per cent must be chance: a lottery has no memory. :: It need not be chance. If nine tickets in ten are sold on Fridays, so are nine winning ones in ten.
- [ ] Nothing: winners and Fridays go together. :: Buyers and Fridays do. Compare with the share of all tickets.
hint: What share of all tickets is sold on a Friday?
explain: If ninety per cent of all tickets are sold on Fridays, the day tells you nothing. Turning a condition round needs the size of both groups.

=== skill | foundations.expectation-variance | Expectation and variance
practice: Multiply each value by its weight and add, then write every covariance term of a sum before you leave one out.
diagnostic: the mean beside the median and the share of cases with a gain, and the correlation between the parts of a sum
risk: a frequent small gain that hides a rare large loss, or a sum of risks treated as independent

--- v1
You may sell insurance against a flood to 1,000 houses on one river for 100 each. Each house has a chance of 1 % to lose 8,000. The expected gain is 20 a house. What do you check before you sign?

- [ ] Whether 1,000 houses are enough for the average to settle :: With independent houses they would do nicely. On one river they are close to a single house.
- [ ] Whether you gain in most years :: You do, in 99 of 100. That is exactly the trap.
- [ ] Nothing more: a positive expected gain is a good contract :: On average it is. You also have to survive the year with the flood.
- [x] Whether the houses flood together :: If one flood hits them all, you gain 100,000 in 99 years of 100 and lose 7.9 million in the other.
hint: What is the covariance between two neighbours on a river?
explain: The mean of a sum does not care about dependence. Its variance does: with full dependence, 1,000 contracts carry the risk of one that is 1,000 times as large.

--- v2
A fund reports for its clients: mean yearly gain 1,200, median gain −150. What does the pair of numbers tell you?

- [x] At least half of the clients lost, and a few gained a great deal. :: The median is below zero, and only large gains can lift the mean so far above it.
- [ ] One of the two must be wrong. :: Both can be right. They answer different questions.
- [ ] The typical client gained 1,200, and a few lost. :: The typical client lost 150. The 1,200 comes from a few.
- [ ] The gains are normally distributed around 1,200. :: Then the mean and the median would be the same.
hint: Which of the two can be moved by one very large gain?
explain: Mean far above median is the signature of a long right tail. Ask for the share of clients who lost, and for the largest gains.

--- v3
"The standard deviation of one contract is 30. For the sum of ten independent ones it is 95, and for their average 9.5." What do you correct?

- [ ] The sum has 300, because ten times 30 is 300. :: Only if all ten move together. For independent contracts the variances add.
- [ ] The average has 3, a tenth of 30. :: It has a tenth of 95. The sum is divided by ten, and so is its spread.
- [x] Nothing: both follow from the variances. :: Ten times 900 is 9,000, and its root is 95. The average divides that by ten.
- [ ] The average has 30, like each contract. :: Averaging independent risks lowers the spread, here by the root of ten.
hint: What adds up for independent variables: the standard deviation or its square?
explain: For a sum, write the variances and all covariances. At a correlation of 1 the sum would have 300, and the average 30.

=== skill | foundations.law-large-numbers | Law of Large Numbers
practice: Say which law your draws come from, and check that it has a mean, before you say what the average settles on.
diagnostic: how the average moves as the sample doubles, and which part of the population can enter the sample at all
risk: a very large sample that settles, with great precision, on the mean of the wrong population

--- v1
A shop learns the average rating of a product from its website, where 40,000 buyers have voted. What does the average settle on as votes come in?

- [ ] The average opinion of all buyers :: Only if buyers voted as if drawn by lot. Voting is a choice.
- [ ] No value: each new vote can still move it :: By less and less. A rating from 1 to 5 has a mean, so its average settles.
- [ ] The rating that most people gave :: That is the mode. An average settles on a mean.
- [x] The average opinion of buyers who like to vote :: The average settles on the mean of the law it is drawn from, and that law contains voters only.
hint: From which population is each new vote a draw?
explain: The law of large numbers keeps its word about the population that you sample, not the one that you have in mind.

--- v2
The average of a ratio of two noisy changes is 0.8 after 100 observations, 4.1 after 1,000 and −0.6 after 10,000. What do you suspect?

- [ ] An error in the code, because averages must settle :: They settle if there is a mean to settle on.
- [x] A denominator that can come close to zero :: Single observations then outweigh all others at every sample size. The ratio has no mean.
- [ ] A sample that is still too small :: At 10,000 an average with a finite variance has long calmed down.
- [ ] A trend in the data :: A trend would move the average in one direction.
hint: What does one tiny denominator do to the sum?
explain: Without a mean, more data do not help. Take the ratio of the averages instead of the average of the ratios.

--- v3
"We have lost the last ten rounds, so by the law of large numbers we are due for a win." What is wrong?

- [x] The past is outnumbered, not made up for. :: The ten losses stay. Their share of the average fades as rounds are added.
- [ ] The law needs at least thirty rounds to work. :: It names no number, and with thirty the reasoning would be just as wrong.
- [ ] Ten losses in a row prove that the game is unfair. :: They may raise a doubt. That is not what the sentence claims.
- [ ] Nothing: over time wins and losses must balance out. :: Their shares do, in a fair game. The difference in their counts usually grows.
hint: Do past rounds change the chances of the next one?
explain: Averages settle because the past is swamped, not because it is corrected.

=== skill | foundations.central-limit-theorem | Central Limit Theorem
practice: Judge the normal limit by skewness over the root of n, and look at the two sides of an interval apart.
diagnostic: 8.5 points times the skewness over the root of n, and the share of the total that the largest value carries
risk: a rule about thirty observations, applied to data with a long tail

--- v1
You have the claims of 200 insured people. The skewness is about 5, and the largest claim is 12 % of the total. You need an interval for the average claim. What do you print?

- [x] A studentised bootstrap interval, and the largest claim beside it :: It stretches to the side where the danger lies, and the reader sees who carries the average.
- [ ] The mean plus and minus 1.96 standard errors, since 200 is more than 30 :: At this skewness it lies below the truth in more than 5 % of samples and hardly ever above.
- [ ] An interval for the mean of the logarithms, carried back :: That is an interval for a middling claim. The average is much larger.
- [ ] The interval without the largest claim :: The claim was paid. Leaving it out lowers the answer to a question about averages.
hint: 8.5 times 5 over the root of 200 is 3 points.
explain: The normal limit has hardly begun. The studentised bootstrap repairs most of the damage and keeps the question.

--- v2
A simulation shows that an interval covers the truth in 95.0 % of samples. Of the misses, 4.1 % lie below the truth and 0.9 % above. Can it be used for the claim "costs are at most X"?

- [ ] Yes: the total coverage is exactly as promised. :: Two errors cancel in the total. Only one of them matters for this claim.
- [x] No, because the upper end is too low too often. :: In 4.1 % of samples, where 2.5 % was promised. A claim about one side needs that side to be right.
- [ ] Yes, after dividing the 4.1 % by two. :: It is already the error of one side.
- [ ] No: exactly 95 % must be a coincidence. :: Coincidence or not, the trouble lies in how the 5 % are shared out.
hint: Which end of the interval does the claim use?
explain: With skewed data the total comes right long before the sides do. Report both sides of a simulated coverage.

--- v3
A report has 5,000 claims, far from normal, with a skewness of 3. It prints the usual 95 % interval for their mean all the same. What do you say?

- [ ] It is wrong: the interval needs normal data. :: It needs a nearly normal average. The data may have any shape with a finite variance.
- [ ] It is wrong: such data must go into logarithms first. :: The interval would then be for the mean of the logs, which is another number.
- [x] It is fine: each side is off by less than half a point. :: 8.5 × 3 over the root of 5,000 is 0.36 points.
- [ ] It is fine: with 5,000 claims the data turn normal. :: The average does. The claims keep their long tail at every sample size.
hint: What has to be normal, the claims or their average?
explain: The skewness over the root of n is 0.04 here. With 50 such claims it would be 0.42. The rule would then ask for 3.6 points, more than the 2.5 there are: the normal limit has not begun.

=== skill | foundations.estimator-properties | Estimator properties
practice: Say what a miss costs, then compare recipes by average, spread and typical miss in a simulation where you know the truth.
diagnostic: the bias beside the standard deviation, both at your own sample size, and the number of estimates that will be averaged
risk: "unbiased" read as "close", or "consistent" read as "good at this sample size"

--- v1
You must forecast next month's sales in each of 200 small shops. Recipe A takes each shop's own average and is unbiased. Recipe B pulls every average halfway to the average of all shops. Each shop orders by its own figure. How do you choose?

- [ ] Take A, because it is unbiased. :: B is biased on purpose. A shop that orders by the figure pays for the whole miss, not for its bias.
- [ ] Take A: over 200 shops the errors cancel. :: They would if the figures were averaged. Here each shop lives with its own.
- [ ] Take the one with the smaller standard error on the printout. :: A printed standard error leaves the bias out, so B would win unseen.
- [x] Compare their squared misses in months neither has seen. :: Bias and spread are both in it, in the proportion in which the shops pay for them.
hint: What does one shop lose when its figure is wrong?
explain: One estimate, used once: the mean squared error decides. Pulling small noisy averages together often lowers it.

--- v2
In a simulation the truth is 2.00. Recipe A gives on average 2.00, 2.00 and 2.00 at 50, 200 and 800 observations, with a spread of 0.40, 0.39 and 0.40. Recipe B gives 1.80, 1.95 and 1.99, with 0.20, 0.10 and 0.05. What do you read?

- [ ] A is better: its average is right at every sample size. :: Its single results are not. They miss by 0.40, however much you collect.
- [ ] B is not consistent, because it is wrong on average at 50. :: Consistency asks where it goes, not where it starts.
- [x] A is unbiased and learns nothing; B is biased and learns. :: The spread of A does not fall, so A is not consistent. Both the bias and the spread of B do.
- [ ] Both are consistent: both averages end near 2.00. :: The average of A does. A single estimate from A does not come closer.
hint: Look along the row of spreads.
explain: Unbiased and consistent are two different promises. At 800 observations A typically misses by 0.40, and B by about 0.05.

--- v3
"With $n-1$ the variance is unbiased. So its root is an unbiased estimate of the standard deviation, and the most accurate one." What is wrong?

- [x] Both steps: a root bends averages, and unbiased is not most accurate. :: With five normal observations the root is 6 % too low, and dividing by six misses less in squares.
- [ ] The divisor: $n$ makes the variance unbiased. :: With $n$ it is too small on average. Deviations are taken from the sample's own mean.
- [ ] Only the last step: a root keeps an average where it is. :: Only a straight line does that. The average of roots lies below the root of the average.
- [ ] It holds, but only for normal data. :: With $n-1$ the variance is unbiased for every law that has one. The root spoils it for all of them.
hint: Take 1 and 9. Compare the average of the roots with the root of the average.
explain: Unbiasedness does not survive a curve. Accuracy is a question of bias and spread together, and of what a miss costs.

=== skill | foundations.monte-carlo | Monte Carlo experiments
practice: Fix the truth, the law of the data and the measure of success first, then report every simulated figure with its own standard error.
diagnostic: the number of simulated samples, and the root of p(1 − p)/R beside each share
risk: a difference between two methods that is smaller than the noise of the simulation

--- v1
You want to show that your interval covers in 95 % of samples and a rival's in 94 %. How do you design the simulation?

- [ ] Separate samples, 1,000 for each of the methods :: Each share then has an error of 0.7 points, and their difference one of about 1 point.
- [ ] One very large sample, so that the noise averages out :: One sample shows whether the interval holds the truth once, not how often.
- [x] The same 20,000 samples for both methods :: Shared samples remove most of the noise from the difference, and 20,000 make the rest small.
- [ ] As many samples as it takes until the difference shows :: Stopping when the result pleases bends it.
hint: What moves between two methods when both see the same samples?
explain: Give both methods the same draws and compare them sample by sample. Then state the number of runs and the standard error of each share.

--- v2
A table in a paper lists the coverage of six methods from 200 simulated samples: 0.955, 0.945, 0.960, 0.935, 0.950, 0.940. What do you look at first?

- [ ] The method with 0.950: it hits the target :: It hits it by luck as easily as by merit.
- [ ] The method with 0.935: it covers least :: It lies one standard error below 0.95.
- [ ] The average of the six, 0.948 :: An average over methods answers no question that anybody asked.
- [x] How many samples stand behind each share :: With 200 each has a standard error of 1.5 points. All six lie that close to 0.95, so the table ranks noise.
hint: Work out the root of 0.95 × 0.05/200.
explain: With 200 samples nothing between 0.92 and 0.98 is news. The table needs about 10,000.

--- v3
"We simulated the estimator once with a million observations. It came out at 0.503 and the truth is 0.500, so it is unbiased." What is wrong?

- [x] It tests where the estimator goes, not its average in small samples. :: One huge sample speaks about consistency. Bias was claimed.
- [ ] The estimator is biased, because 0.503 is not 0.500. :: A single estimate is never exactly the truth.
- [ ] A million observations are too few to judge a bias. :: The number of observations is not the matter; the number of samples is.
- [ ] Nothing: an error of 0.003 is as good as none. :: The error of one sample says nothing about the average of many.
hint: Over what does the average in "right on average" run?
explain: Bias is the average error over many samples of the size you will use. Simulate many samples of that size.

=== skill | foundations.bootstrap | Bootstrap inference
practice: Redraw the units that were drawn, build the estimate anew each time, and studentise when the data are skewed.
diagnostic: what one redraw consists of, and whether the estimate is a smooth function of averages
risk: redrawing single rows when the data came in groups or in time

--- v1
You have test scores of 3,000 pupils from 50 schools that were picked at random. You want a standard error for the average score. What do you redraw?

- [ ] 3,000 pupils, with replacement :: Pupils of one school share a head, a street and a syllabus. Redrawn one by one, they look like 3,000 pieces of news.
- [ ] 60 pupils inside each school, so that every school counts :: That keeps the 50 schools fixed and leaves out the largest source of chance.
- [ ] One pupil from each school, which makes them independent :: It throws most of the data away.
- [x] 50 whole schools, with replacement :: Schools were drawn, so schools are redrawn, each with all its pupils.
hint: Which draw would come out differently if the study were done again?
explain: Redraw the unit that chance picked. The pile then contains the differences between schools, which are most of the uncertainty.

--- v2
A bootstrap pile of 5,000 values has tall spikes at a dozen points and nothing between them. What do you look at?

- [ ] The number of redraws, which must be too small :: More redraws would make the same spikes sharper.
- [x] The statistic, which may take only a few values :: A median of few values, or a largest value, can only return what the sample already holds.
- [ ] The random seed :: Another seed would show the same picture.
- [ ] The width of the bars in the plot :: Finer bars would not fill the gaps.
hint: Which statistics can take only a few values when a sample is redrawn?
explain: Averages move smoothly from redraw to redraw. Order statistics jump. For extremes the pile is wrong however large the sample is.

--- v3
"The bootstrap needs no assumptions, so I redrew the 120 months of my series one by one." What is wrong?

- [ ] 120 months are too few for a bootstrap. :: They may be few, but that is not the mistake in the sentence.
- [ ] The series should have been in logarithms. :: The scale has nothing to do with memory.
- [x] Redrawn one by one, the months are taken as independent. :: It breaks the link between one month and the next, and the standard error comes out too small.
- [ ] Nothing: that is what assumption-free means. :: No method is free of assumptions. This one assumes that rows can be shuffled.
hint: What would a shuffled history look like?
explain: Redraw blocks of neighbouring months, long enough to hold the memory. For American growth this raises the standard error by two fifths.

=== skill | foundations.test-power | Power and the significance filter
practice: Before the data, compare 2.8 standard errors with the smallest effect that would matter.
diagnostic: the effect one expects, divided by the standard error the design will have
risk: a significant estimate from a small study, read as the size of the effect

--- v1
You can afford 200 people in each of two groups. The outcome has a standard deviation of 1, and the scheme can hardly move it by more than 0.10. What do you do?

- [ ] Run it and see: a significant result would then be convincing. :: With a standard error of 0.10 the power is 17 %, and what passes is about 2.5 times too large.
- [ ] Run it, and compute the power from the estimate afterwards. :: Power computed from the estimate only repeats the p-value in other words.
- [ ] Test at 1 %, to be on the safe side. :: That lowers the power further, and whatever passes exaggerates more.
- [x] Look for a sharper design or more people before you begin. :: The study can find 0.28, nearly three times the effect you expect.
hint: The standard error is the root of 2/200.
explain: The smallest effect found with 80 % power is 2.8 standard errors, here 0.28. Plan with that number before a single person is asked.

--- v2
Six small studies of one drug report effects between 0.4 and 0.6, all just significant. One large study reports 0.12, with a standard error of 0.03. What do you look at first?

- [ ] The average of the seven estimates :: Six of the seven passed a gate that only large estimates pass.
- [x] The standard errors of the six small studies :: If they are near 0.2, nothing below 0.4 could have been reported as significant.
- [ ] What the large study did wrong, because it stands alone :: Its estimate is four standard errors from zero and needs no luck to be seen.
- [ ] The count: six large effects against one small :: Counting studies counts what the gate let through.
hint: What is the smallest estimate that a small study can call significant?
explain: Six estimates just above the gate are what a small true effect looks like when only significant results are printed.

--- v3
"The effect must be strong, since we found it with only 30 people." What is wrong?

- [x] With 30 people, only large estimates can be significant. :: The gate lies at 1.96 standard errors, and with few people that is far out.
- [ ] Nothing: a small sample makes a significant result more impressive. :: The p-value has already taken the sample size into account.
- [ ] Thirty people are too few for a t test. :: Its level can be right in small samples. The trouble is the size of what passes.
- [ ] A one-sided test should have been used. :: That would move the gate a little and change nothing in the argument.
hint: How large must an estimate be to pass in a small study?
explain: The smaller the study, the larger an estimate has to be to pass, whatever the truth is.

=== skill | foundations.multiple-testing | Many tests
practice: Name the family of tests and the promise it gets, no false star or few false stars, before you see a p-value.
diagnostic: the number of tests, looks and choices that stood behind the ones that are shown
risk: the best of many results, reported with the p-value of a single one

--- v1
A trial has three outcomes on which a law depends. A mistake on any of them would be costly. Which rule fits?

- [ ] Each p-value below 0.05 :: Three independent tries at 5 % give 14 % for at least one false star.
- [ ] Benjamini and Hochberg's rule at 10 % :: It allows a tenth of the stars to be false, which suits long lists that are followed up.
- [ ] No rule, because the outcomes were named in advance :: Naming them stops the search. It does not count the three tries.
- [x] Holm's or Bonferroni's rule over the three :: They hold the chance of even one false star at 5 %.
hint: Can this decision live with one false star?
explain: A few claims that must each stand alone need the strict promise. With three tests it costs little power.

--- v2
A paper tests 40 traits of firms and stars 9 of them by Benjamini and Hochberg's rule at 10 %. How do you read the list?

- [ ] Each of the nine has a chance of 90 % to be true. :: The promise is about the list as a whole, and about the average over studies.
- [x] About one of the nine may be false, and nobody knows which. :: One tenth of nine is close to one, on average over such studies.
- [ ] At least eight of the nine are surely true. :: In a single study the false share can be larger, above all when the traits move together.
- [ ] The chance of any false star is 10 %. :: That would be the strict promise. With nine stars, one false one is quite likely.
hint: What is held at 10 %: a chance, or a share?
explain: The rule holds the expected share of false stars. It is a promise about a list that will be followed up.

--- v3
"We looked at the data in several ways and report the clearest specification, p = 0.03." What is wrong?

- [ ] A p-value of 0.03 is not small enough. :: A lower line helps little when the number of looks is unknown.
- [ ] The specifications should have been averaged. :: An average has its own law, and the choice would still be hidden.
- [x] The clearest of several looks is not one test. :: The smallest of many p-values falls below 0.05 far more often than one does.
- [ ] Nothing, as long as every specification can be defended. :: Each may be reasonable. Choosing among them by their result is what breaks the promise.
hint: How often does at least one of twenty true nulls fall below 0.05?
explain: With 32 defensible correlations and nothing there, two studies in five still found a star. Report all of them, or name one beforehand.

=== skill | foundations.influence-functions | Influence functions
practice: Compute the pull of every observation on the estimate, take the standard error from their spread, and read the names of the largest.
diagnostic: the largest pulls divided by n, beside the estimate itself
risk: a t-statistic taken as proof that many observations agree

--- v1
You estimate the effect of a grant on the profits of 900 shops: 40 a month, t = 2.4. What do you do before you write that the grant works?

- [ ] Drop the shops with the highest profits and estimate again. :: That answers a different question, and the cut was made on the outcome.
- [ ] Nothing: t = 2.4 makes luck an unlikely explanation. :: It does. It does not say how many shops carry the result.
- [ ] Take logarithms of profits, so that no shop is large. :: Losses have no logarithm, and an effect on the average log is not an effect on the average.
- [x] Find how many shops, left out, would turn the sign. :: With t = 2.4 it may be as few as six. Their names tell you whether that matters.
hint: At least t² observations are needed to undo a result.
explain: The t-statistic speaks about luck, the pulls about who carries the result. A careful table has both.

--- v2
The pull of one firm on an estimated elasticity is 90. There are 3,000 firms and the estimate is 0.25. What happens if the firm is left out?

- [ ] The estimate falls by about 90. :: The pull is for each unit of share, and one firm is a share of 1/3,000.
- [ ] The estimate hardly moves, with 3,000 firms. :: It loses an eighth of itself. That matters a good deal.
- [x] The estimate falls by about 0.03. :: Ninety over 3,000: an eighth of the whole effect hangs on one firm.
- [ ] The standard error doubles. :: It would shrink, because the largest pull no longer counts.
hint: Divide the pull by the number of firms.
explain: Leaving out one observation takes about its pull over n from the estimate. Here that is 0.03 of 0.25.

--- v3
"Our estimate is an average of 50,000 people with t = 2.1, so no small group can be behind it." What is wrong?

- [x] A few observations can always be behind t = 2.1. :: The floor is t², here between four and five, however large n is. Normal data would need about a third of one per cent.
- [ ] The sample is too small for the normal limit. :: Fifty thousand is plenty. The trouble is not the shape of the distribution.
- [ ] An average cannot be trusted at all; the median should be used. :: The average answers a fair question. One should know who carries the answer.
- [ ] Nothing: a large sample protects against single observations. :: It protects against any one of them, not against a small group with strong pulls.
hint: How does the number needed depend on n?
explain: What counts is the effect against the noise of one person, t over the root of n. A large sample does not make that larger.

=== skill | foundations.delta-method | The delta method
practice: Find the scale on which the estimate is closest to normal, linearise there, and carry the interval back.
diagnostic: the size of the derivative at the estimate, and how far a denominator lies from zero in standard errors
risk: a standard error carried over to a new scale without multiplying by the slope

--- v1
You have two shares with their standard errors, 0.12 (0.01) and 0.08 (0.01), from independent samples. You are asked for the ratio with an interval. What do you do?

- [ ] Divide the two intervals end by end, to be safe :: The extremes of both do not come together, so the result is too wide.
- [ ] Report 1.5 with a standard error of 0.01 :: The error of a ratio depends on both shares and on their size.
- [x] Take logarithms, and transform the ends back :: The squared error of a log ratio is the sum of the two (se over share) squared.
- [ ] Report 1.5 with the standard error of the difference, 0.014 :: That belongs to 0.12 − 0.08, not to 0.12/0.08.
hint: What is the derivative of log p?
explain: On the log scale the squared error is (0.01/0.12)² + (0.01/0.08)² = 0.15². The interval runs from 1.12 to 2.01.

--- v2
A turning point is computed as −b/(2c), with b = 4.0 (0.5) and c = −0.02 (0.012). What do you look at before you print a delta-method interval?

- [ ] Whether b is significant :: It is, by a wide margin, and that does not help.
- [ ] Whether the sample is larger than 30 :: The number of observations is not the matter. The precision of c is.
- [ ] Whether b and c are correlated :: The correlation belongs in the formula. It does not rescue a denominator near zero.
- [x] How far c lies from zero, in its own standard errors :: Only 1.7. The ratio may then be almost anything, and the straight line fails.
hint: What happens to b/c when c passes through zero?
explain: With a denominator that may be zero, turn the question round and test each value of the turning point. The set may have no end, and that is the honest answer.

--- v3
"The log wage gap is 0.60 with a standard error of 0.05, so the gap is 82 % with a standard error of 5 points." What is wrong?

- [ ] The gap should be 60 %. :: A log gap of 0.60 is a factor of 1.82, so 82 % is right.
- [x] The error must be multiplied by 1.82. :: That is the slope of the exponential at 0.60. The error is about 9 points: 100 × 1.82 × 0.05.
- [ ] The error should be divided by the root of n. :: A standard error already contains the sample size.
- [ ] Nothing: a transformation does not change a standard error. :: Only adding a constant leaves it alone.
hint: How steep is the exponential at 0.60?
explain: The delta method multiplies the error by the derivative. On a steep piece of curve a small step sideways is a large step up.
