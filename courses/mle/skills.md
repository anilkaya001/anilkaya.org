=== skill | mle.likelihood | Likelihood construction
practice: Write one factor for each observation that says exactly what was seen of it, and add their logarithms.
diagnostic: what one row adds to the sum: a density, a chance beyond a limit, or a chance between two
risk: treating a value that was cut off as if it had been seen to the end
after: foundations.bootstrap, ols.robust-standard-errors

--- v1
A bank follows loans until today. Some were repaid early and the others are still running. You want the law of the time to early repayment. What does a loan that is still running after 14 months put into the likelihood?

- [ ] The density at 14 months. :: That would say that it was repaid exactly then.
- [ ] Nothing: its time is not known. :: You know that it is longer than 14 months. Leaving it out keeps the short ones.
- [x] The chance of lasting longer than 14 months. :: That is exactly what was seen of it.
- [ ] The average time of the loans that were repaid. :: Nobody saw that number for this loan, and the repaid ones are the quick ones.
hint: Say in words what you saw of this loan.
explain: Each row puts in the probability of what was seen of it, no more and no less.

--- v2
A survey writes 250,000 for every income of 250,000 or more. You fit a law to 5,000 incomes, and 90 of the rows hold exactly 250,000. What do you check first?

- [x] That those rows enter with the chance of 250,000 or more. :: The form says "at least this much", so the likelihood must say it too.
- [ ] That those rows are dropped as outliers. :: They are the top of the distribution, and without them it ends too early.
- [ ] That the incomes are in thousands. :: The unit moves the heights and leaves the fitted law where it is.
- [ ] That the routine needed only a few steps. :: It climbs the wrong hill just as quickly.
hint: Ninety equal incomes are no coincidence.
explain: Entered as a density, a limit says "exactly 250,000". That pulls the upper tail in, and the fitted law understates how high incomes go.

--- v3
"The likelihood of this model is 10⁻⁹⁵, so the model is almost surely false." What is wrong?

- [ ] A likelihood that small must be an error of the software. :: It is normal: every row multiplies the product by one more factor.
- [ ] The logarithm should have been taken first. :: That gives −218.7, the same number in another dress.
- [ ] The sample is too small, and more rows would raise it. :: More rows make the product smaller still.
- [x] It is the probability of the data, not of the model. :: Only next to the likelihood of a rival does the number mean anything.
hint: What does one more row do to the product?
explain: Every model finds the exact data it saw improbable. A likelihood is a judge between models and says nothing about one alone.

=== skill | mle.score | Score equations
practice: Set the slope of the log-likelihood to zero and read what the equation makes equal.
diagnostic: the size of the slope at the reported estimate, next to the size of one standard error
risk: software that says converged at a point where the slope is not zero

--- v1
You fit a logit with a constant to 400 applicants, of whom 120 were accepted. Then you add up the 400 fitted chances. What must come out?

- [ ] 200, as a model that is unsure says one half. :: The constant moves the average chance to where the data are.
- [x] Exactly 120. :: At the top the slope for the constant is zero, and that slope is the sum of outcome minus chance.
- [ ] About 120, but only in a large sample. :: The estimate solves this equation exactly, in every sample.
- [ ] That depends on the other columns. :: The equation of the constant holds whatever else is in the model.
hint: Write the slope with respect to the constant and set it to zero.
explain: A slope set to zero makes two things equal. For a constant they are the number of acceptances and the sum of their chances.

--- v2
Software prints an estimate of 2.41, a standard error of 0.30, the word "converged", and a slope of 1.9 at the estimate. What does the slope say?

- [x] The top lies about 0.17 further up. :: One step is slope over bend, and here that is 1.9 × 0.30². It is more than half a standard error.
- [ ] Not much: no computer reaches a slope of exactly zero. :: The size matters. This one asks for a step you would notice.
- [ ] The estimate is 1.9 standard errors away from zero. :: That would be 2.41 over 0.30, which is 8.
- [ ] The law is false, for a true law has slope zero. :: Every hill has slope zero at its top. This place is not the top.
hint: One over the squared error is the bend.
explain: A slope has units, so judge it by the step it asks for. Here that is 0.17, and the software stopped too early.

--- v3
"At the true law the scores have mean zero. Ours add up to zero, so our law is the true one." What is wrong?

- [ ] Scores add up to one, as probabilities do. :: They are slopes, and slopes may cancel.
- [ ] The argument holds only in large samples. :: It does not hold in any sample.
- [ ] The scores should have been squared before they were added up. :: Squares cannot add up to zero. They measure information.
- [x] They add up to zero under any law. :: The estimate was chosen so that they do. That is how the top was found.
hint: Who chose the value at which you add them up?
explain: What is true by construction is no evidence. Compare the scatter of the scores with the bend, or the law with a wider one.

=== skill | mle.information | Information and curvature
practice: Read the standard error off the curvature at the top, and ask which observations supplied it.
diagnostic: the second derivative at the estimate, in the units of the parameter
risk: a standard error from a place where the hill is flat or bends the wrong way

--- v1
You want to know the default rate of a new kind of loan with a standard error of a tenth of the rate. So far 2,500 loans have brought 25 defaults. What do you do?

- [ ] Nothing: 2,500 loans are plenty. :: They hold 25 events, and one over the root of 25 is 20 per cent.
- [ ] Wait for another 2,500 loans. :: Fifty defaults leave an error of 14 per cent.
- [x] Wait until about 100 defaults have been seen. :: One over the root of 100 is 10 per cent.
- [ ] Record the time of each default to the hour. :: A finer clock adds no events.
hint: The error, as a share of the rate, depends on one count.
explain: Information about a rare event is counted in events, not in rows. Half the error needs four times as many.

--- v2
From the top of hill A you lose 0.5 points of log-likelihood by moving 3 units. From the top of hill B the same move costs 2 points. Both hills are smooth. What are the two standard errors?

- [ ] 1.5 and 3. :: The steeper hill is the surer one.
- [x] 3 and 1.5. :: The loss is half the squared distance, counted in standard errors.
- [ ] 3 and 0.75. :: Four times the loss means twice the distance, not four times.
- [ ] Nobody can tell without the data. :: Near the top the shape of the hill is all you need.
hint: One standard error from the top costs half a point.
explain: For A, 3 units cost half a point, so 3 is one standard error. For B they cost 2 points, so they are two standard errors.

--- v3
"We have 100 firms with twelve monthly rows each, and a firm hardly changes in a year. The curvature gives a tiny standard error, so we are very sure." What is wrong?

- [ ] The curvature should be taken at zero and not at the top. :: At the top is where it measures how sharp the answer is.
- [ ] Curvature has nothing to do with standard errors. :: For independent rows and the right law it gives them.
- [ ] Nothing: more rows always mean more information. :: Only rows that could have come out differently bring any.
- [x] It counts twelve near copies of a firm as twelve independent stories. :: Paste the file in twice, and the error shrinks again.
hint: What would the curvature do if every row were pasted in twice?
explain: The curvature is a sum over rows that are taken to be independent. Here the firms are the stories, so cluster by firm.

=== skill | mle.mle-identification | Likelihood identification
practice: Ask whether another value of the parameters gives the same law for everything you can observe.
diagnostic: the profile likelihood of the parameter you report
risk: a point estimate picked from a ridge on which every point fits as well

--- v1
A shop's daily sales come from the number of visitors times the chance that a visitor buys. You see only the sales. You want the chance. What do you do?

- [x] Count the visitors at the door on some days. :: A second column can tell the two parts from each other.
- [ ] Fit both from many starting values and keep the best. :: Each start ends at another pair with the same height.
- [ ] Collect another year of sales. :: That sharpens the product and never its parts.
- [ ] Set the chance to one half, which is neutral. :: Then the answer is your assumption in disguise.
hint: Which combination of the two decides what you see?
explain: Sales depend on the product alone. More of the same data cannot split it, and other data can.

--- v2
Two runs of one routine are printed. Run 1: a = 0.8, b = 2.5, height −431.27. Run 2: a = 2.0, b = 1.0, height −431.27. What do you look at?

- [ ] The first run, which was also the first to converge. :: Its height is no better than that of the second.
- [ ] The average of the two runs. :: a = 1.4 and b = 1.75 give a product of 2.45, which leaves the ridge.
- [x] The product a × b, which is the same in both. :: It is 2.0 each time. The data fix the product, and the hill is level along it.
- [ ] The routine, which must have missed the only top. :: Nothing promises a single top, and here there is a whole ridge.
hint: Look for a number that is the same in both runs.
explain: Two places at one height, and a product that both of them share: that is a ridge. Report the product, which the data do fix.

--- v3
"The routine converged and gave the coefficient a standard error of 4,812. So the parameter is identified, only imprecise." What is wrong?

- [ ] Every large standard error means that nothing is identified. :: A small sample gives large errors on hills with a clear top.
- [ ] The sample is too small, and more rows would cure it. :: More rows sharpen a hill. They cannot bend a ridge.
- [ ] Nothing: what has a standard error is identified. :: The software prints one whenever a matrix can just be inverted.
- [x] A routine also stops where there is no top, and prints such an error. :: It looks for a slope of zero. A ridge has one everywhere, and a road without end has nearly one far out.
hint: Does a routine look for a top, or for a level place?
explain: Identification is a question about laws, not about output. Ask whether another value would show you the same data.

=== skill | mle.numerical-optimization | Numerical optimisation
practice: Start from several places, bring parameters to one scale, and check slope and curvature at the end.
diagnostic: the slope, the curvature and the height that each start reached
risk: a number that moves when the tolerance does

--- v1
A routine warns that a matrix is nearly singular. Income stands in single euros, and all other columns lie between 0 and 1. The coefficient of income is 0.0000031. What do you do first?

- [ ] Drop income, whose coefficient is nearly zero. :: For 40,000 euros more, it moves the index by 0.12.
- [ ] Ask for a finer tolerance. :: The trouble lies in the matrix and not in the last digits.
- [ ] Ignore the warning, now that the routine has converged. :: The standard errors come from the inverse of that matrix.
- [x] Put income in ten thousands and run it again. :: With columns of like size, the matrix can be inverted safely.
hint: How much do 40,000 euros more change the index?
explain: The unit of a column is yours to choose. A scale of 40,000 enters the bend squared, and rounding then swallows the small entries.

--- v2
A logit is fitted twice, to two samples. These are the heights after each step.

| Step | Sample A | Sample B |
|---|---|---|
| 1 | −498.30 | −511.00 |
| 2 | −497.20 | −507.70 |
| 3 | −497.15 | −506.49 |
| 4 | −497.15 | −506.04 |
| 5 | −497.15 | −505.88 |

What do you look at in B?

- [ ] Its height, which is 8.7 points lower than that of A. :: These are two samples, so their heights cannot be compared.
- [ ] The number of steps, which is too small. :: More steps lead further along the same road.
- [ ] Nothing more: the last gain is small. :: Small is not enough. Ask how it became small.
- [x] Each gain, beside the one before it. :: Each is about 37 per cent of the last. That is the pace of a hill without a top.
hint: Divide each gain by the one before it.
explain: Near a top the gains collapse, as they do in A. A steady share of about 0.37 in a logit points to separation.

--- v3
"The package printed converged, so this is the maximum." What is wrong?

- [x] The word says only that a stopping rule was met. :: Slope, bend, trace and other starts say whether it was a top.
- [ ] Nothing, as long as the package is widely used and tested. :: Five of them once gave five answers to one probit.
- [ ] Only Newton's method finds a maximum. :: Many routines can, and every one of them can stop elsewhere.
- [ ] The result should have been printed with more digits. :: More digits of a wrong place are no help.
hint: What did the routine check before it printed the word?
explain: A routine knows where it stopped and why. Whether that is the top of the hill is for you to check.

=== skill | mle.mle-robust-inference | Robust likelihood inference
practice: Say which part of the law you trust, and take standard errors that need no more than that part.
diagnostic: the ratio of the sandwich standard error to the one the model prints
risk: correct coefficients with standard errors several times too small

--- v1
You want the ratio of average hospital costs under two treatments. Costs are in euros, they are not whole numbers, and they scatter wildly. A colleague proposes a Poisson regression. What do you do?

- [ ] Refuse, as costs are not counts. :: The ratio of averages does not need a count.
- [ ] Round the costs to whole euros first. :: The law was never true and need not be.
- [ ] Take it, with the standard errors it prints. :: They believe that the variance equals the mean, in euros.
- [x] Take it, with sandwich standard errors. :: Only the form of the average must be right.
hint: Which part of the law does a ratio of averages need?
explain: The slope of a Poisson likelihood compares outcomes with averages and asks nothing else. The error bar is where the false law would hurt.

--- v2
A Poisson slope has a standard error of 0.012 from the bend and of 0.047 from the sandwich. What do you look at next?

- [ ] The slope, which must be four times too large. :: The two errors say nothing about where the estimate lies.
- [ ] The starting values. :: A Poisson hill has one top, and both errors were taken there.
- [x] The variance of the outcome against its fitted average. :: A factor of 3.9 means a variance near 15 times the average.
- [ ] The larger error, which is a mistake of the software. :: It counts the scatter as it is.
hint: What does the bend believe about the variance?
explain: The gap is an alarm about the law. Square it to see by how much the variance outgrows the mean, and check the form of the average too.

--- v3
"We use robust standard errors, so it does not matter whether the model is right." What is wrong?

- [ ] Nothing, for that is what robust means. :: The word is about the error bar only.
- [ ] Robust errors are always larger, so at least they are safe. :: They can be smaller too, and size is not the point.
- [ ] It holds only if the data are normal. :: Normal data would not rescue a wrong average.
- [x] They leave the estimate where it is, whatever it stands for. :: With the wrong form of the average, they surround the wrong number.
hint: Which numbers in the table change when you ask for robust errors?
explain: The sandwich repairs the error bar and never the law. First say what your estimate stands for if the law is false.

=== skill | mle.model-comparison | Likelihood model comparison
practice: Compare likelihoods of the same data in the same units, and choose the test by how the models are related.
diagnostic: whether one model is the other with a restriction, and whether the restriction lies inside the range
risk: a difference in log-likelihood read against a table that does not apply

--- v1
Two laws are fitted to the weeks until 300 people found a job: a Weibull law, height −812.3, and a lognormal law, height −808.9. How do you judge the gap?

- [ ] Twice the gap is 6.8, against $\chi^2$ with two degrees. :: Neither law is a special case of the other.
- [ ] The higher one is closer, as both have two parameters. :: It is higher on these 300 people. The gap may be chance.
- [x] Divide the gap by its own standard error over the 300 people. :: It is a sum of 300 differences, and such a sum has an error.
- [ ] Take the law whose estimates have the larger t statistics. :: Those compare parameters with zero, not laws with each other.
hint: What is the gap a sum of?
explain: Each person votes for one law or the other. If the votes scatter widely around a small average, the sample cannot tell.

--- v2
A report compares two models of wages.

| | Outcome | Rows | Log-likelihood |
|---|---|---|---|
| Normal law | log of the wage | 1,000 | −640 |
| Gamma law | the wage | 988 | −2,310 |

What do you look at first?

- [x] The outcome and the rows, which differ. :: Logs against levels, and 12 people missing: the heights cannot be compared yet.
- [ ] The gap, which is 1,670 points. :: It would change if wages were paid in cents.
- [ ] The number of parameters, to compute AIC. :: AIC inherits the same trouble from the heights.
- [ ] The number of steps each fit needed. :: That says nothing about the fit.
hint: What would the second height do if wages were in cents?
explain: Subtract the sum of the log wages from the first height, and fit both laws to the same rows. Then compare.

--- v3
"Eight more columns raised the log-likelihood by 3.1, so the larger model is better." What is wrong?

- [ ] Likelihoods cannot compare models of different size. :: They can, once you know what chance alone would add.
- [ ] The gain should be at least 1.92 for each column. :: That is the bar for one column. For eight together it is 7.75.
- [ ] Nothing: the higher top is the better model. :: The larger of two nested models is never lower.
- [x] Eight useless columns would add about 4 points on average. :: Each one brings about half a point for free.
hint: How much would eight columns of dice add?
explain: Twice the gain is 6.2, and the 5 per cent bar with eight degrees is 15.5. These columns did less than dice would do.

=== skill | mle.em-algorithm | The EM algorithm
practice: Climb from many first guesses, look at the bend where each climb stops, and take standard errors from the hill itself.
diagnostic: the height each start reached, and the share of the distance that one step leaves
risk: a climb that rests on a ledge and is reported as the top

--- v1
EM for two groups has run once, from the default guess, and the software says "converged". What do you do next?

- [ ] Lower the tolerance and report the same run. :: A finer tolerance moves you along the same path to the same place.
- [ ] Use the chances as labels and compute two averages with their standard errors. :: The errors would pretend that the labels had been seen.
- [ ] Switch to three groups to see whether the fit improves. :: That is another question. First find the top of this one.
- [x] Start it from twenty other guesses and compare the heights they reach. :: The climb is local, so where it ends depends on where it began.
hint: What does the proof of EM say about other hills?
explain: Each step is sure to go up, and nothing more is promised. Only other starts can show other tops.

--- v2
Two runs of the same EM routine are printed. Run A: 6 steps, height −812.4. Run B: 900 steps, height −809.8. What do you look at?

- [ ] Run A, which converged faster. :: Speed says how much information is missing nearby, not how high you are.
- [x] The heights: A stopped on a lower top or a ledge. :: Height decides, and the number of steps does not.
- [ ] The average of the two estimates. :: Between two tops lies a valley.
- [ ] The routine: EM should always need the same number of steps. :: The number of steps depends on the start and on how much the groups overlap.
hint: Which number measures the fit?
explain: The steps say how slow the road was. The height says where it led.

--- v3
"EM filled in the missing labels, so we computed the standard errors from the completed table." What is wrong?

- [x] The errors leave out that the labels are guesses. :: The true curvature is that of the likelihood of what was seen.
- [ ] The labels should have been filled in at random. :: One random filling would still be treated as if it had been seen.
- [ ] Standard errors do not exist for mixtures. :: They do, from the curvature of the log-likelihood at the top.
- [ ] Nothing, once the algorithm has converged. :: Convergence does not turn a guess into an observation.
hint: How many of the labels did anybody observe?
explain: A completed table looks like full information. The information you have is less, by the part that went missing with the labels.

=== skill | mle.hidden-regimes | Mixtures and regimes
practice: Print the centre, spread, share and average stay of each group before you give it a name.
diagnostic: what separates the fitted groups, and how long a stay in each lasts
risk: a regime that is named for the story you wanted and not for what the likelihood found

--- v1
A two-state model of returns reports: state 1 has mean 0.04 and spread 0.6, state 2 has mean 0.03 and spread 1.9. What do you call them?

- [ ] A bull and a bear market :: The means are the same. Nothing here is about direction.
- [ ] A normal state and an outlier :: You need the average stay to say so, and it is not printed.
- [x] A calm and a wild market :: The states differ in spread and in nothing else.
- [ ] Before and after a crisis :: The table says nothing about dates.
hint: In which number do the two states differ?
explain: Names follow from the fitted numbers. Here the likelihood found volatility, whatever the analyst was looking for.

--- v2
A fitted chain has $p_{11} = 0.10$ and $p_{22} = 0.98$. What does state 1 look like?

- [ ] A long recession :: A stay in state 1 lasts 1/(1 − 0.10), about 1.1 periods.
- [x] Single unusual periods, scattered over the sample :: It almost never stays for a second period.
- [ ] The state the series spends most of its time in :: Stays in state 2 last 50 periods, stays in state 1 about one.
- [ ] A state that cannot be left :: It is left nine times out of ten.
hint: How long does a stay last on average?
explain: The average stay is one over (1 − the chance of staying). A state that lasts one period is an outlier with a name.

--- v3
"Two normals fit better than one, with p = 0.01, so there are two types of customer." What is wrong?

- [x] A single law with fat tails or a skew also beats one normal. :: The test says that one normal is not enough. It does not count types.
- [ ] The p-value should be below 0.001 for mixtures. :: No level turns "not one normal" into "two types".
- [ ] A mixture always has more parameters, so it always fits better. :: True, and the test allows for that. The jump to types is the trouble.
- [ ] Customers cannot be described by a normal law. :: They might be. The error is in the conclusion, not in the bell.
hint: What else is not a single normal law?
explain: A mixture is one way to describe a shape. Show that the groups differ in something you did not fit before you call them types.

=== skill | mle.penalised-likelihood | Penalties and cross-validation
practice: Choose the strength of a penalty on data that took no part in the fit, with every step repeated inside each fold.
diagnostic: the held-out loss as the penalty moves, with its spread across folds
risk: a model judged on the data that chose it

--- v1
You have 90 firms, 70 candidate predictors and no idea which of them matter. The goal is to forecast next year's sales. What do you do?

- [ ] Least squares on all 70, which is unbiased. :: Unbiased on average, and wildly wrong in the one sample you have.
- [ ] Least squares on the predictors that are significant one by one. :: Seventy tests let several useless ones in and throw faint ones out.
- [x] A ridge or a lasso, with the penalty chosen by cross-validation. :: A little bias removes most of the noise of 70 estimates.
- [ ] Collect more predictors until the R² passes 0.9. :: With 90 firms that happens by itself, and it says nothing about next year.
hint: How far off are 70 estimates made from 90 firms?
explain: The first step towards zero costs almost no bias and removes noise. Data that were held out say how far to go.

--- v2
A lasso was fitted with four penalties. The table shows its mean squared error. Which penalty do you take?

| Penalty | 0.01 | 0.05 | 0.2 | 0.8 |
|---|---|---|---|---|
| On its own data | 0.4 | 0.7 | 1.0 | 1.6 |
| On held-out data | 2.9 | 1.6 | 1.5 | 1.9 |

- [ ] 0.01, with the smallest error on its own data :: Its held-out error of 2.9 is the worst of all.
- [x] 0.2, with the smallest held-out error :: Held-out data measure what you will meet.
- [ ] 0.8, where the two errors are closest :: A small gap is worth nothing when both errors are large.
- [ ] None: the two rows disagree :: They must. One of them saw the outcomes it is judged on.
hint: Which row speaks about new data?
explain: The error on your own data only grows with the penalty. The held-out error falls and then rises, and its lowest point is the choice.

--- v3
"We standardised, picked the twenty best predictors on all 200 patients, and then tuned the lasso by cross-validation." What is wrong?

- [x] The hidden patients helped to pick the twenty. :: So every fold had already looked. The choice belongs inside the folds.
- [ ] Twenty predictors are too many for a sample of 200 patients. :: The lasso can handle more than that.
- [ ] Standardising is not allowed before a lasso. :: It is needed, since the penalty treats all coefficients alike.
- [ ] Nothing: cross-validation protects against overfitting. :: It protects only the steps that are repeated inside it.
hint: Which step used the outcomes of everybody?
explain: Any step that looks at the outcome is a part of the fit. Repeat it without the hidden patients, or the reported error is flattery.

=== skill | mle.post-selection | Inference after selection
practice: Report how many variables were searched, and test the survivors on data the search never saw.
diagnostic: how often the same search finds something in pure noise
risk: a t statistic of 2.5 that was the best of sixty

--- v1
You searched 40 candidate traits in 1,000 survey answers and want a believable t statistic for the winner. The survey has just been repeated with 1,000 new people. What do you do?

- [ ] Pool the 2,000 answers and report the t of the winner. :: Half of the pool chose the winner, so the t is still flattered.
- [x] Compute the t of that one trait on the new people only. :: They had no part in the choice, so the usual law holds.
- [ ] Search the 40 traits again on the new people. :: Then the new answers do the choosing, and nothing is left to test.
- [ ] Multiply the first p-value by two. :: The search had 40 chances, not two.
hint: Which people did not help to choose?
explain: Choose with one sample and test with another. Given the choice, the second sample does not know that anybody searched.

--- v2
A paper reports: "stepwise selection from 25 variables; final model with 5; all t statistics between 2.0 and 2.7". What do you look at?

- [ ] The R² of the final model, which should be high :: Selection from 25 useless variables also gives a respectable R².
- [ ] Whether all five signs agree with theory :: Welcome, but a story can be found for most signs.
- [x] What the same procedure finds in pure noise :: If it often returns five such variables, the table says nothing.
- [ ] The F statistic of the final model :: It is flattered by the same search.
hint: What would dice have given?
explain: Shuffle the outcome, run the whole procedure again, and count. That shows what the t statistics are worth after such a search.

--- v3
"The lasso dropped the control for age, so age does not matter and the effect of training is estimated cleanly." What is wrong?

- [x] Age may still move both training and pay. :: It added too little to the prediction to be worth its price. Leaving it out can bias the effect of training.
- [ ] The lasso should have been a ridge, which drops nothing. :: Ridge shrinks the control instead, and part of the same bias remains.
- [ ] Age should have entered together with its square. :: Perhaps, but the claim fails without it.
- [ ] Nothing: a zero means no effect. :: A zero means not worth its price, in this sample and at this penalty.
hint: What was the lasso asked to do well?
explain: Selection for prediction is not selection of controls. For the effect of one treatment, look for variables that predict the outcome or the treatment.
