=== skill | var.var-stationarity | Memory and stationarity
practice: Give the memory of a series as a half-life with its interval before you model it.
diagnostic: the half-life that the estimate implies, and whether its interval reaches a random walk
risk: a short record that makes a slow series look quick
after: ols.robust-standard-errors

--- v1
Forty quarters of an unemployment rate give an autoregression with φ = 0.88. A minister asks how long a rise will last. What do you say?

- [ ] Half of it is gone after five quarters, by the half-life of 0.88. :: The record is too short to show slow memory, so this half-life leans to the short side.
- [ ] 88 % of the rise is permanent, because that is what φ says. :: 88 % is what remains after one quarter, and it goes on shrinking.
- [ ] Nothing can be said until φ is significantly below one. :: The range itself is the answer, and a minister can use it.
- [x] Five quarters for half of it by the estimate, and more likely longer. :: The estimate is too low by about (1 + 3φ)/T = 0.09, and 0.97 has a half-life of nearly six years.
hint: In which direction does a short record err?
explain: Least squares sees too quick a return to the mean, because it takes the average of a short record for the mean. Say the half-life and say that it leans to the short side.

--- v2
Three series have the memories 0.30, 0.64 and 0.96 a quarter. For which of them does today's value still help to forecast two years ahead?

- [x] For the third only, because 0.96 to the power of eight is 0.72. :: The others have forgotten nearly everything by then.
- [ ] For all three, since all of them are above zero. :: After eight quarters 0.64 has become 0.03, and 0.30 is gone.
- [ ] For the first. It is estimated most precisely. :: Precision of φ is not memory.
- [ ] For none, because all three series are stationary. :: Stationary means that memory fades, not that it is short.
hint: Raise each number to the power of eight.
explain: Memory multiplies. Small differences near one are large differences in years.

--- v3
"The estimate of φ is 0.97 with a standard error of 0.02. That is below one, so the series returns to its mean." What is wrong?

- [ ] Nothing. An estimate below one means a return to the mean. :: Nearly every estimate from a random walk is below one.
- [ ] The standard error of a time series has to be doubled first. :: The trouble near one is the shape of the law, not a factor of two.
- [x] The interval reaches one, and the estimate leans low. :: The record cannot tell a slow return from none.
- [ ] φ has to be compared with zero and not with one. :: That answers whether there is memory at all, which nobody doubts.
hint: What would the same regression give for a random walk?
explain: Near one, least squares is biased towards zero and not normal. A claim about returning to the mean needs a test made for that case.

=== skill | var.var-lag-selection | Choosing the lag length
practice: Let the question choose the lags, fit every order on the same periods, and show the answer for several.
diagnostic: how the answer at your horizon moves from one order to the next
risk: a short model that is sure of a wrong answer

--- v1
Thirty years of monthly data on three series. BIC takes two lags, AIC nine. You need the effect of a shock after three years. What do you show?

- [x] Nine or more lags, with shorter orders beside them. :: Long horizons lean on late lags, and the comparison shows how much.
- [ ] Two lags. BIC finds the true order in the end. :: The end may be far away, and three years is where a missing lag shows.
- [ ] The order that gives the smoothest response. Noise is rough. :: Smoothness is what a model that is too short produces.
- [ ] The average of the two responses, so that neither rule decides alone. :: That hides a disagreement which is itself the finding.
hint: What does a system with two lags know about month nine?
explain: One lag too many costs width, and the band shows it. One too few bends the answer, and its band does not say so.

--- v2
Two quarterly series, 200 quarters. Lags two, three and four raise twice the log-likelihood by 12, 9 and 40. BIC asks 21 for each. Which order does it take?

- [ ] Four, because the fourth lag gains 40 and costs only 21. :: It has to buy lags two and three as well: 61 gained, 63 paid.
- [ ] Two, the first lag with a gain above zero. :: Twelve does not pay for 21.
- [ ] Three, because the middle of the range is the safest. :: Lag three gains least of all.
- [x] One, because all three lags together gain 61 and would cost 63. :: Lags are bought from the first one on, not singly.
hint: To reach the fourth lag, what else must be paid for?
explain: The rule compares whole models. Here a strong lag one year back stays hidden behind two weak ones. Look at the gains yourself before you accept the order.

--- v3
"For each order we used as many quarters as it allowed, and took the lowest AIC." What is wrong?

- [ ] AIC must not be used with quarterly data, only with annual data. :: The frequency is not the matter.
- [x] The orders were judged on different quarters. :: The order with one lag also had to explain the first quarters, which may be wild ones. So the scores cannot be compared.
- [ ] The highest AIC should have been taken and not the lowest. :: Smaller is better.
- [ ] Nothing. More data for the short orders is an advantage. :: For estimating the final model, yes. For a contest between orders, no.
hint: Would you compare two runners on different tracks?
explain: Fix the sample at the longest order first. Once the order is chosen, fit it again on everything.

=== skill | var.var-estimation | Estimating the system
practice: Give every equation the same regressors, run least squares for each, and keep the covariance of the surprises.
diagnostic: coefficients in one equation against periods in the record
risk: more coefficients than the record can pay for

--- v1
A VAR with eight series and four lags is planned on 100 quarters. What do you point out first?

- [ ] The eight equations must be estimated together, by maximum likelihood. :: With equal regressors that gives the same numbers.
- [ ] The surprises may be correlated, and that biases least squares. :: Correlation between equations does not move the estimates.
- [ ] Nothing, as long as the largest root is smaller than one. :: Stability says nothing about precision.
- [x] Every equation has 33 coefficients, and only 96 quarters to learn them from. :: That is three quarters for each one. Fewer series, fewer lags or a prior that shrinks: one of them is needed.
hint: Count one equation: a constant and four lags of eight series.
explain: The number of coefficients grows with the square of the number of series. A forecast from such a system is mostly noise, and module 7 shows the cure.

--- v2
Two equations of a VAR share all regressors. Their residuals have a correlation of 0.6. A package offers "seemingly unrelated regressions". What will it change?

- [x] Nothing in the coefficients, because the regressors are the same. :: With equal regressors the correlation drops out of the formula.
- [ ] It removes the bias that the correlation causes. :: There is none to remove.
- [ ] It makes the standard errors smaller by about 40 %. :: The estimates are the same, and so is their precision.
- [ ] It sets the correlation to zero. :: The correlation is a fact about the surprises. No estimator changes it.
hint: Where does the covariance matrix go in the proof?
explain: Joint estimation helps when equations have different regressors. A VAR gives all of them the same.

--- v3
"Money has a t statistic of 0.9 in the equation of output, so money tells us nothing about output." What is wrong?

- [ ] The critical value should be 1.65 and not 1.96. :: 0.9 is below both.
- [ ] t statistics have no meaning in a VAR, because the regressors are correlated. :: They have their usual meaning for one coefficient. The claim is about more than one.
- [x] That entry speaks about one lag and about one quarter ahead. :: Its other lags, and its road through other series, may carry a lot.
- [ ] Money should be removed now, and the system fitted again. :: That builds the mistake into the model.
hint: In the American system, whose voice carries the forecast two years ahead?
explain: Test all lags of a series together, and look at the horizon you care about. A single small entry decides neither.

=== skill | var.var-stability | Stability of a system
practice: Print the largest root of the stacked system before you read any response beyond a year.
diagnostic: the size of the largest root, and its half-life
risk: calm entries that explode together

--- v1
A VAR in log levels has a largest root of 1.01. You are asked for a projection ten years ahead. What do you do?

- [ ] Project. One per cent above one makes no difference. :: Over forty quarters it multiplies a deviation by one and a half, and it never stops.
- [x] Do not project, and look for trends and breaks first. :: A root at one says that levels wander, and other models are made for that.
- [ ] Set the root to 0.99 by hand. The model must be stable. :: That changes the answer without a reason that anybody can check.
- [ ] Drop the series with the largest coefficient and fit the system again. :: The root belongs to the system, not to its largest entry.
hint: What does a deviation do in a system with a root above one?
explain: A root near one is a question about the levels: do they wander, and do they wander together? Settle that before you look ten years ahead.

--- v2
Two series each keep 0.6 of themselves. One takes 0.5 of the other's last value, the other takes 0.4. What happens after a surprise?

- [x] It grows without end, because the larger root is above one. :: It is 0.6 + √0.2 = 1.05. Each answer calls forth another.
- [ ] It fades, because every number in the matrix is below one. :: Numbers below one can add up on the way round.
- [ ] It fades at once. The two answers cancel. :: Both have the same sign, so they reinforce each other.
- [ ] That cannot be said without the correlation of the surprises. :: The correlation decides what comes together today, not what follows.
hint: The roots are the share kept, plus and minus the root of the product.
explain: Stability belongs to the whole matrix. Find the roots and do not judge by the entries.

--- v3
"The response after five years is still +2 %, so the effect is permanent." The largest root is 0.98. What is wrong?

- [ ] Nothing. Five years is the long run for quarterly data. :: At 0.98 a quarter, two thirds of a deviation are left after five years.
- [ ] A root of 0.98 means that the effect is over after a year. :: It means that 2 % of it goes each quarter.
- [ ] The response should first be divided by 0.98. :: That corrects nothing.
- [x] The model says that it fades, half in 34 quarters. :: Slow is not permanent, and the band around so slow a root is wide.
hint: How long does 0.98 need to become a half?
explain: Say which of the two you mean. A stable model has no permanent effects on its own series. If the root cannot be told from one, say that the record does not decide.

=== skill | var.impulse-responses | Impulse responses
practice: Say in a sentence about people who moves first within the period, and show the other order beside it.
diagnostic: the correlation of the surprises, and the quarters that carry it
risk: an order of columns that nobody chose

--- v1
Two series have surprises with a correlation of 0.02. A referee asks why you put prices before the rate. What do you answer?

- [ ] That prices are always slower than rates, as everybody knows. :: That is a claim about the world. Here you do not even need it.
- [ ] That the likelihood of the data prefers this order. :: Both orders have the same likelihood, always.
- [x] That the order hardly matters with a correlation of 0.02. :: The gap between two orders is proportional to the correlation. Show both, and nobody needs to choose.
- [ ] That the software asks for an order and this one is usual. :: It does ask for one, and that is no reason for this one.
hint: What is the gap between the two orders made of?
explain: With uncorrelated surprises both orders draw the same lines. Two lines on one plot answer the referee.

--- v2
A rise in the rate moves output by 0 in the same quarter under one order and by −0.9 under the other. After two years both say −0.4. What can be reported without choosing?

- [ ] Nothing at all, because the two orders contradict each other. :: They agree about the second year, and that is worth saying.
- [x] The effect after two years, because both orders agree on it. :: What they share does not hang on the order. Add that the first quarter depends on the assumption.
- [ ] The average response in the first quarter, which is −0.45. :: No assumption gives that number.
- [ ] The first order, because a zero is a cautious choice. :: Zero is a strong claim about how fast output reacts.
hint: Which of the numbers does the assumption touch?
explain: Separate what the assumption produces from what the data say under every assumption considered. Two orders are only two of many, so say which you tried.

--- v3
"Our shock is identified, because the Cholesky factor of a covariance matrix is unique." What is wrong?

- [ ] The Cholesky factor of a covariance matrix is never unique. :: With a positive diagonal it is, once the order is fixed.
- [ ] The covariance matrix has to be made diagonal before it is factored. :: Then there would be nothing to factor.
- [ ] Nothing. Uniqueness is exactly what identification means. :: Uniqueness after an assumption does not make the assumption true.
- [x] It is unique for one order, which you chose. :: Another order gives another factor of the same matrix.
hint: What would the student next door get, whose file has other columns first?
explain: The mathematics turns an order into one set of shocks. It cannot tell you that the order is right.

=== skill | var.forecast-error-variance | Shares of a forecast error
practice: Give each share with its order, its horizon and a band, and say that it counts surprises only.
diagnostic: how far the share moves when the order changes
risk: a small share read as "does not matter"

--- v1
You write that oil shocks have 30 % of the error in forecasts of output two years ahead. What must stand beside the number?

- [x] The order of the series, and a band. :: A share follows from an assumption and is estimated with error. Show it under the other plausible order too.
- [ ] The t statistic of the oil price in the equation of output. :: That is one coefficient, and it is not about a share.
- [ ] The $R^2$ of the equation of output, as a check. :: It splits what was explained, not what was missed.
- [ ] Nothing. The shares add up to one, which proves them. :: They add up to one under every order.
hint: Which two things would change the number without any new data?
explain: A share is a product of data and assumption. Print both, or the reader takes the assumption for a fact.

--- v2
One quarter ahead, the first of three series has shares of 100, 0 and 0 %. What does this tell you about the economy?

- [ ] That the first series drives itself and listens to nobody. :: One quarter ahead this is so by construction.
- [ ] That the other two series can be dropped from the system. :: Look at longer horizons, and at the other orders.
- [x] Nothing, because the first place in the order makes it so. :: The first surprise is its own shock by definition.
- [ ] That the first series is not correlated with the other two. :: It may be. The order gives all that they share to the first.
hint: What does the first shock look like in a chain of regressions?
explain: Some numbers in such a table are assumptions in the clothes of results. The first row at the first horizon always is.

--- v3
"The bank's shocks have only 3 % of the error of inflation. A bank that did nothing would do as well." What is wrong?

- [ ] Three per cent is a large share for a single shock. :: Large or small, it does not measure what the sentence claims.
- [x] The share leaves out what the bank does by its regular rule. :: That may do all the work. Without the rule, the coefficients themselves would be others.
- [ ] The share should be computed for output and not for inflation. :: The mistake is in what a share means, not in the series.
- [ ] Shares must not be computed for a variable that policy sets. :: They can be. They only answer another question.
hint: What keeps a ship on course: the mistakes at the helm, or the steering?
explain: Shocks are what policy did by surprise. Steering is in the coefficients, and the decomposition does not see it.

=== skill | var.granger-forecasting | Granger causality and forecasting
practice: Say "helps to forecast", and print the errors of real forecasts beside the test.
diagnostic: the joint test on all lags, with a lag to spare for slow series, and a contest on later data
risk: a relation that has ended and still passes on the whole record

--- v1
Consumer mood helps to forecast sales, p = 0.01. A chain plans an advertising campaign to lift the mood. What would tell it whether that raises sales?

- [ ] The same test with more lags and a longer record. :: It would still compare forecasts and push nothing.
- [ ] The same test in the other direction, from sales to mood. :: That sales do not forecast mood would not show that mood makes sales.
- [ ] A larger system that also holds incomes and prices. :: It can remove a false signal. It still pushes nothing.
- [x] The campaign in half of the towns, chosen by chance. :: Then somebody has pushed, and chance has made the two halves alike.
hint: What has to happen to the mood that never happened in the record?
explain: A forecast uses mood as a sign. The campaign wants it as a lever. Only a push, or something as good as one, shows whether the lever is connected.

--- v2
A test on sixty years gives F = 6.1. In real forecasts of the last twenty years the new series makes the errors 4 % larger. What do you look at first?

- [x] The same test on the early and on the late years. :: The relation may have ended, and the long record would still remember it.
- [ ] The critical value of F at 1 % and not at 5 %. :: The test is not in doubt.
- [ ] A longer list of series that might help as well. :: That adds luck, not an explanation.
- [ ] The $R^2$ of the whole record, to see how large it is. :: It repeats what F already says.
hint: What do the sixty years have that the last twenty lack?
explain: A sure finding about the whole record and useless forecasts now fit together well. The relation may have ended, or a few wild years may have made it. Split the record and see.

--- v3
"x does not Granger-cause y (p = 0.40), so x has no effect on y." What is wrong?

- [ ] With p = 0.40 the effect is there with a chance of 60 %. :: A p-value is not the chance of a hypothesis.
- [ ] The test needs p below 0.40 only when the record is long. :: No threshold turns this into the claim.
- [x] Silence in this test is not absence. :: The effect may come within the quarter, or through a third series. The test sees only what past x adds one step ahead.
- [ ] Nothing. The absence of effects is what it tests. :: It tests forecasts, one step ahead, in one system.
hint: List the roads from x to y that the test cannot see.
explain: The test can also lack power in a short record. Say what was tested: the past of x adds nothing that this record can show.

=== skill | var.shock-identification | Naming a shock
practice: Say which number the data cannot give, who supplies it, and what every admissible answer agrees on.
diagnostic: the ends of the set of answers that fit, beside the one that is shown
risk: an assumption printed as a finding
after: var.impulse-responses

--- v1
A VAR of growth and inflation is to say whether the fall of a certain quarter came from demand. Both series surprised strongly downwards. What do you need?

- [ ] An order of the two series, to compute the shocks. :: An order gives one answer. Here you can have what all sensible answers share.
- [x] Only the signs that give the two shocks their names. :: Supply pushes output and prices apart, so demand must have fallen at every admissible angle.
- [ ] A longer record. One quarter proves very little. :: The question is about that quarter, and its surprises are known.
- [ ] A witness from outside that is tied to demand shocks. :: It would help with the size. The sign is already settled.
hint: Ask what no admissible story can avoid.
explain: Use the weakest assumption that answers the question. Some quarters are clear in every story.

--- v2
How much of the surprises in output is demand? A table says 100 % with output first in the order, 65 % with a long-run zero, 3 to 100 % with signs. Which entry is a finding?

- [ ] The first, because it is the sharpest of the three. :: It follows from the assumption that supply does not touch output within the quarter.
- [ ] The average of the three. Each has its own error. :: An average of assumptions is nobody's assumption.
- [x] The second and the third, each with its assumption. :: Other data would have changed both. Print the band of the second as well, which is wide.
- [ ] None of them, because no data can identify a shock. :: The last two use the data. They say how far each assumption gets.
hint: Which number would have been the same with any other data?
explain: Ask of every number whether other data could have changed it. If not, it is an assumption in the clothes of a result.

--- v3
"No rotation was preferred, so our median response is free of prior beliefs." What is wrong?

- [ ] Nothing. A prior that is uniform over angles is neutral. :: Uniform over angles is not uniform over responses.
- [ ] The mean should have been used in place of the median. :: Both come from the same prior.
- [ ] The number of draws was probably too small for a stable median. :: More draws show the prior more clearly.
- [x] Equal weight on rotations is itself a strong belief about the responses. :: Data never correct it. With two series it favours extremes, with many it favours zero.
hint: What does a point spread evenly on a sphere say about its first coordinate?
explain: The likelihood does not contain the rotation, so its prior is its posterior. Show the prior, and show the ends of the set.

=== skill | var.external-instruments | A witness from outside
practice: Print how strongly the witness moves the surprise it speaks about, then argue that nothing else moves it.
diagnostic: the first-stage F of the witness, and its link to other news of the same day
risk: a witness who speaks for two shocks at once
after: iv2sls.weak-instrument-diagnostics

--- v1
You have a list of eleven quarters in which taxes were changed for reasons that had nothing to do with the economy. How do you use it in a VAR?

- [ ] As one more series in the VAR, ordered last. :: Last, it would be taken for an answer to all the others. First in the order it could serve.
- [ ] To drop all the other quarters from the sample. :: The lags need the whole record.
- [x] As a witness, through its covariances with the surprises. :: The ratio of two of them is an instrumental-variable estimate: the response to a tax shock, up to scale.
- [ ] As a dummy variable, whose t statistic then tests the effect. :: That answers whether the quarters were special, not what one point of tax does.
hint: What does the covariance of the list with each surprise pick out?
explain: The list knows when the shock came. The VAR knows what the past explains. Their covariance is the column you are looking for.

--- v2
A witness has a first-stage F of 3. The response of output to one point of the rate comes out as −2.4, with a usual interval from −4.0 to −0.8. How do you read this?

- [x] As a ratio whose denominator may be near zero. :: The usual interval does not know that. Print a set that does not lean on strength, even if it is endless.
- [ ] As a fall in output, since the interval lies below zero. :: The interval assumes a normal ratio, and a weak first stage does not give one.
- [ ] As proof that the witness is invalid, because F is below 10. :: Weak is not the same as invalid.
- [ ] As a sign that the VAR needs more lags. :: Lags do not make the witness speak louder.
hint: What stands in the denominator?
explain: Strength and validity are two questions. An F of 3 leaves the first one open, and the usual interval does not know it.

--- v3
"Rates jumped in the half hour around the announcement. Nothing else happened in it, so the jump is a pure policy shock." What is wrong?

- [ ] Half an hour is too short for markets to react at all. :: They react in seconds.
- [x] The announcement can also reveal what the bank knows. :: Then the jump mixes a decision with news about demand.
- [ ] Daily data would be safer. The noise averages out. :: A day holds more news from elsewhere.
- [ ] Nothing. A short window removes all other shocks. :: It removes other events. It does not split the event itself.
hint: What two things can a central bank reveal when it raises rates?
explain: A clean window is not a clean message. Look at what expected growth does in the same half hour. If it rises with the rate, two shocks may be speaking at once.

=== skill | var.local-projections | Work it out and look it up
practice: Print projection and system side by side with the same lags, and lengthen the system where they part.
diagnostic: the gap between the two at the horizon you report, and whether more lags close it
risk: a narrow band around a number that a short system made up
after: var.impulse-responses

--- v1
Three years after a rise of the rate, a VAR with four lags puts output 0.2 % lower (90 % band −0.4 to 0.0). A projection with the same lags says −1.1 % (−1.9 to −0.3). What do you do next?

- [ ] Report the VAR. Its band is much narrower. :: The band believes in the four lags, and the gap puts exactly these in doubt.
- [ ] Report the mean of the two, which is −0.65 %. :: The mean of a right number and a wrong one is a third number.
- [ ] Report the projection. It does not make any assumptions. :: It uses the same order of the series, and it has a list of lags as well.
- [x] Give the VAR eight and then twelve lags, and see where it goes. :: If it walks towards −1.1, four lags had missed something.
hint: How large would the gap be if both had the whole past?
explain: With all lags the two estimate one number. A gap comes from missing lags, from luck, or from a world that changed. More lags close the first kind only.

--- v2
A projection looks twelve quarters ahead, so neighbouring residuals share eleven quarters. What is the simplest way to an error you can trust?

- [x] One lag more than a forecast needs, and the plain robust error. :: The regressor becomes a pure surprise, and its products with the residuals are uncorrelated.
- [ ] Every twelfth quarter only, so that no two windows overlap. :: That is honest, and it throws away eleven quarters out of twelve.
- [ ] The change over the last quarter as the outcome, in place of the level. :: Then the regression answers a different question.
- [ ] No repair at all, because least squares is unbiased anyway. :: The coefficient may be fine. The usual error is far too small.
hint: Must the residuals be uncorrelated, or their products with the cleaned regressor?
explain: The error of a slope is made of products. One factor that stands alone in its quarter is enough to make them uncorrelated.

--- v3
"A projection has no model behind it, so nobody has to say which shock is which." What is wrong?

- [ ] It needs normal errors, and that is a model as well. :: It is least squares, and no shape is assumed.
- [ ] Its model is the VAR with the same number of lags. :: With few lags the two can be far apart.
- [x] What it controls for today says which shock it is. :: That is what the order of a VAR does. Leave today's output out, and the rate stands first.
- [ ] Nothing. That is the great advantage of the method. :: Its advantage lies in long horizons, not in naming shocks.
hint: What happens to the coefficient when today's output leaves the regression?
explain: How to estimate and how to name are two questions. The projection is an answer to the first.

=== skill | var.state-dependence | One record, split in two
practice: Fix the state before the shock, print the difference with its error, and count spells instead of quarters.
diagnostic: the share of calendars pushed along the record that show a difference as large
risk: two verdicts taken for a comparison
after: var.local-projections

--- v1
After a rise of the currency, exports fall by 3.0 % (error 1.2) when oil is dear and by 1.4 % (error 1.0) when it is cheap. Does the currency matter more when oil is dear?

- [ ] Yes, because only the first of the two effects is significant. :: That compares each number with zero and not with the other.
- [x] This record cannot tell. :: The difference is 1.6 with an error of about 1.6. The errors of two unrelated estimates add up like the sides of a right angle.
- [ ] Yes. 3.0 is more than twice as large as 1.4. :: The ratio of two uncertain numbers is more uncertain still.
- [ ] No, because the intervals overlap and so the effects are the same. :: Overlap does not make them equal. A difference of one error rules out neither zero nor three.
hint: Work out the error of the difference.
explain: √(1.2² + 1.0²) = 1.56. State the difference, its error, and what they leave open.

--- v2
A study splits 240 months into 60 months of panic and 180 others. The 60 months lie in three spells. How much does the study know about panic in general?

- [ ] As much as 60 observations can tell. :: Months of one spell share their causes, their policies and their news.
- [ ] As much as 240 observations can tell, since all are used. :: The rarer state limits the comparison.
- [ ] Nothing at all. Panic cannot be measured. :: It can be measured. It has just been rare.
- [x] Little more than three observations can tell, one for each spell. :: Remove one spell, and a third of the evidence is gone.
hint: How would the result look if one of the spells had not happened?
explain: Push the calendar of panic along the record and compare again. Three spells find a difference almost anywhere.

--- v3
"I use the official dates of recessions, which a committee fixes about a year later. In recessions the effect of spending is small." What is wrong?

- [x] The outcome helps to choose the state. :: The dates were fixed with knowledge of what followed. A quarter in which spending worked may never be called a recession.
- [ ] Official dates have errors and should be replaced by one's own. :: Own dates would have the same flaw if they looked ahead.
- [ ] Recessions are too short for a horizon of two years. :: The state describes the start. The horizon may run beyond it.
- [ ] Nothing. Official dates are the best there are. :: They are the best for history. Here the state must be known at the time.
hint: Who knew in that quarter that it was a recession?
explain: A state is allowed to use only what was known before the shock. Otherwise the regression sorts by its own result.

=== skill | var.minnesota-prior | A belief as invented quarters
practice: Write the belief as a quarter, say how firmly it is held, and print the answer without it beside the answer with it.
diagnostic: the distance between the answers with and without the invented rows
risk: rows that say "it stays where it is" about a series that returns to its usual pace
after: var.var-lag-selection

--- v1
A system holds the growth of exports, the growth of output and a policy rate. The software adds Minnesota rows with centre one for every own first lag. What do you do?

- [ ] Keep the default, because it is the standard in the literature. :: It is the standard for levels, and two of these series are growth rates.
- [ ] Leave the rows out. These series are not levels. :: The belief that distant lags matter little is useful here as well.
- [x] Take centre zero for the two growth rates, and centre one for the rate. :: Growth returns to its usual pace, and the rate stays near where it is.
- [ ] Set all three centres to zero, so that nothing is assumed. :: For the rate this would say that it forgets its level every quarter.
hint: What would you forecast for each series if you had no model at all?
explain: The centre is your naive forecast, written as a coefficient. A level stays, so one. Growth returns, so zero.

--- v2
With firm rows, a system says that dearer oil leaves output unchanged after two years, and its band is narrow. Without rows it says −1.4 %, with a wide band. What do you conclude?

- [ ] There is no effect. The narrow band is the one that counts. :: The rows made it narrow, not the data.
- [x] Little, until you have seen it for several λ. :: The rows themselves say that other series hardly matter. If the answer walks from 0 to −1.4 as λ grows, the belief has been speaking.
- [ ] The effect is −1.4 %, because that number owes nothing to a belief. :: It owes a lot to noise, as the wide band says.
- [ ] The truth lies in the middle, near −0.7 %. :: Nobody has shown that the middle is special.
hint: What do the invented quarters say about the lags of *other* series?
explain: Every Minnesota row about another series says "it moved, and nothing happened here". A small effect is then partly what went in.

--- v3
"A prior biases the coefficients, so a system with a prior must forecast worse than one without." What is wrong?

- [ ] A well-chosen prior causes no bias at all. :: It pulls towards its centre, and that is a bias.
- [ ] Bias does not matter for forecasts, only for coefficients. :: It matters, but it is not the only thing that does.
- [ ] Nothing. A system without a prior is always the safer one. :: With 36 coefficients an equation it was the worst runner in the race.
- [x] A forecast pays for noise as well. :: The rows trade a little bias for much less noise. That is why the past, and not a principle, chooses λ.
hint: What are the two parts of a mean squared error?
explain: Removing noise is worth some bias. How much is a question that the forecasting record can answer.

=== skill | var.prior-tightness | How firmly to believe
practice: Choose λ by the record of one-step forecasts up to the start of the test, once, and print the whole curve.
diagnostic: the log marginal likelihood over a grid of λ
risk: a λ tuned on the years that judge it
after: var.minnesota-prior

--- v1
You have quarterly data from 1970 to 2024, and the system will be judged by its forecasts from 2010 on. What should decide about λ?

- [x] The highest marginal likelihood from 1970 to 2009. :: It adds up forecasts that were made before their quarter was seen.
- [ ] The smallest errors from 2010 to 2024. These are what counts. :: Then the race has chosen the horse, and the result is no forecast record.
- [ ] The best fit from 1970 to 2009, so that no later data are used. :: The loosest belief always fits best.
- [ ] No data at all: λ is 0.2, because many textbooks use it. :: That is a fair start. The past can say more.
hint: Which of these numbers could a forecaster have known at the end of 2009?
explain: The past may choose, and the future may judge. Nothing may do both.

--- v2
Relative to the best, the log marginal likelihood is −0.4 at λ = 0.1, 0 at 0.2, −0.6 at 0.4 and −1.1 at 0.8. What does this curve tell you?

- [ ] That 0.2 is the right value. It has the highest number. :: By so little that a few other quarters could turn it round.
- [ ] That 0.1 is the best choice, because a firmer belief is safer. :: Firm is not safe when the belief is wrong.
- [x] That the data hardly care, so show the answer at 0.1 and 0.8. :: The best beats the worst by a factor of three only.
- [ ] That the computation has failed. There should be a sharp top. :: Flat tops are common in short records and small systems.
hint: The numbers are logs. What is e to the power of 1.1?
explain: A flat curve is a result. It says that the choice of λ is yours, so its consequences have to be printed.

--- v3
"Our λ has the highest marginal likelihood. So what our system says about prices after five years is the best supported answer." What is wrong?

- [ ] The marginal likelihood should be divided by the number of quarters. :: That changes the unit, not the meaning.
- [x] The record judges forecasts of the next quarter, and not of five years ahead. :: At that distance the answer can come from the belief alone.
- [ ] λ should be chosen by BIC and not by the marginal likelihood. :: BIC also judges by one step, and it knows nothing of the belief.
- [ ] Nothing. The best λ is the best for every question. :: The best for one question need not be the best for another.
hint: How many quarters ahead does each term of the sum look?
explain: Move λ and watch the answer. If it swings over five years and not over one quarter, the data support the second and not the first.
