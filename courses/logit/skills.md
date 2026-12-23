=== skill | logit.lpm-limits | What a line through yes and no can do
practice: Use the line for average differences, with robust errors, and a curve for the chance of a person.
diagnostic: the shares in groups of x, drawn over the line, and the average slope of a logit beside its own
risk: a fitted chance of a single person read off a line
after: ols.robust-standard-errors

--- v1
For which of these questions is a line through zeros and ones good enough?

- [ ] Which of 5,000 customers has the largest chance to leave next month? :: You need chances for single people, and the line may promise some of them −8 %.
- [ ] How much does one more year of age add to a chance of 97 %? :: Near the edge a curve flattens, and the line does not.
- [ ] At which income does the chance to own a house pass one half? :: That is read off the shape, which is what the line has wrong.
- [x] How many points more buyers did a coupon bring that was drawn by lot? :: One yes-or-no regressor and an average difference. The line gives it exactly.
hint: Where does nobody ask about a shape or a person?
explain: Two groups need two numbers. As soon as the question is about somebody in particular or about the edges, take a curve.

--- v2
Why does a line through zeros and ones need robust standard errors?

- [x] Because the spread of y changes with x :: It is p(1 − p). Where people agree, y does not vary. Where they are split, it varies most.
- [ ] Because the errors of zeros and ones are not normal :: In a large sample that hardly matters for the slope.
- [ ] Because the sample is large :: The size has nothing to do with it.
- [ ] Because some fitted chances lie outside 0 and 1 :: That is a trouble of its own, and no standard error cures it.
hint: How much do answers vary where 98 of 100 say yes?
explain: The usual formula assumes one spread for all. Here the spread follows from the chance itself, so it cannot be constant unless the line is flat.

--- v3
A line climbs 17 points a step. A logit on the same data climbs 10 points a step, averaged over the people. What is the best explanation?

- [ ] The logit is right: only a logit stays between 0 and 1. :: Both describe the same shares. They answer two questions.
- [ ] One of the two did not converge. :: Least squares cannot fail to, and a logit rarely does with one regressor.
- [ ] The sample is too small to tell the two slopes apart. :: They would differ in a million cases as well.
- [x] The curve is steep where few people stand. :: The line gives that place a large weight, because it splits the sample well. The average over people hardly notices it.
hint: Which steps does the line listen to?
explain: Only for a normal regressor are the line's weights the people themselves. Ask how x is spread before you compare.

=== skill | logit.binary-links | The hidden number behind a yes
practice: Say which law the hidden luck has, and read every coefficient in units of that luck.
diagnostic: the fitted chances of a logit and a probit side by side, above all far from one half
risk: coefficients of two models or two groups compared as if they had one unit

--- v1
A probit gives a training programme the coefficient 0.50. About what will a logit print for the same data?

- [ ] 0.50 :: That needs the same unit of luck in both models, and they differ.
- [ ] 0.30 :: You divided. The logit's unit is the smaller one, so its numbers are larger.
- [x] 0.85 :: The rate is about 1.7 where chances are neither tiny nor huge.
- [ ] It cannot be said for two different models :: They are different, but in the middle their curves lie within one point of each other.
hint: The logistic law spreads its luck wider than 1.
explain: Between 0.80 and 0.90 would be no surprise. A far larger ratio says that most chances lie near 0 or 1.

--- v2
A logit and a probit give 5,000 customers nearly the same chances. Only for the safest group they differ: 0.6 % against 0.1 % to fail. You must price an insurance for that group. What do you do?

- [ ] Take the probit: many small causes add up to a normal law. :: Nobody has seen this luck, and rare failures often have causes of their own.
- [x] Show both prices, and look for failures in that group. :: The form of the tail is an assumption here. Only failures can test it.
- [ ] Take the logit, the more careful of the two. :: It is six times dearer. That is a decision and not a finding.
- [ ] Take the model with the higher likelihood. :: Its lead comes from the middle, where nearly all the customers are.
hint: Which customers decided how the curves were fitted?
explain: Two curves that agree in the middle can differ by a factor in the tail. Data from the middle do not know which is right.

--- v3
You write that people say yes when their hidden number passes 0. A colleague writes 5 instead, for the same data and the same law of luck. How do the two equations for the hidden number differ?

- [ ] The colleague's coefficients are all larger. :: A shift of the line moves no slope.
- [x] The colleague's constant is larger by 5. :: And nothing else differs. The threshold and the constant cannot be told apart.
- [ ] The colleague's chances are smaller: it is harder to pass 5 than 0. :: The constant makes up for it, so that the chances stay.
- [ ] The colleague needs luck with a larger spread. :: The spread sets the unit, and the unit has not moved.
hint: Subtract 5 from both sides.
explain: Only the distance to the threshold counts. So zero is a convention, like the unit.

=== skill | logit.binary-mle | The top of a logit
practice: Check that the walk has arrived: the chances add up to the yeses, in every group with a dummy.
diagnostic: the sum of regressor times surprise at the end, and any coefficient that is huge with a larger error
risk: a number printed on the way up a hill that has no top

--- v1
A logit with a constant is fitted to 100 people, 30 of whom said yes. The fitted chances add up to 34.2. What has happened?

- [ ] Sampling error of the usual size :: There is none in this sum. At the top the two numbers are equal.
- [ ] The model has the wrong shape :: Even a wrong logit keeps this book.
- [x] The software stopped before it reached the top. :: At the top the slope for the constant, 30 minus the sum of the chances, is zero.
- [ ] Nothing. The sum is always a little off. :: That is true of a probit, and even there it would be off by far less.
hint: Which equation belongs to the constant?
explain: Raise the number of steps or put the regressors on similar scales, and add up again.

--- v2
Four people have the fitted chances 1 %, 50 %, 90 % and 99 %. Whose answer teaches you most about the slopes?

- [ ] The first, whose yes would be a great surprise :: It would be, but it comes only once in a hundred times. On average there is little to learn.
- [x] The second :: The weight p(1 − p) is 0.25, against 0.09 and twice 0.01.
- [ ] The third :: The weight is 0.09, about a third of the largest.
- [ ] All four alike, with one observation each :: Each is one row, and the rows carry unequal weights.
hint: Work out p(1 − p) for each.
explain: An open case can go either way, so its answer says something. That is why 10,000 rows with 20 yeses are a small sample.

--- v3
With five regressors the log-likelihood is −120, with the constant alone it is −131. What do you write?

- [x] They matter together: 22 is far out for 5 degrees. :: Regressors that do nothing reach 22 in a chi-squared law about five times in 10,000.
- [ ] The regressors explain 8 % of the variance of the outcome. :: The pseudo R² of 0.084 is a share of surprise, not of variance.
- [ ] The fit is poor: a pseudo R² of 0.084 is small. :: If people hardly differ, even the truth scores low.
- [ ] The five regressors improve the fit by 11 %. :: Eleven is a difference of two heights and no percentage.
hint: Twice the difference of the two heights has a known law.
explain: The test asks whether anything is there. How much it is worth must be read from chances, not from heights.

=== skill | logit.odds-ratios | Reading an odds ratio
practice: Name the chance before and the chance after. Give the odds ratio with the list of what was held fixed.
diagnostic: the chance after, worked out for a low, a middle and a high chance before
risk: "times as likely" said of an odds ratio when the event is common
after: logit.binary-links

--- v1
Half of the untreated patients recover. A logit gives the treatment a coefficient of 1.10. How many of 100 treated patients recover?

- [ ] About 78 :: That adds a quarter of the coefficient, 27.5 points. It is the steepest slope, and the curve bends on the way up.
- [x] About 75 :: The odds go from 1 to e^1.10 = 3.0, and 3 to 1 is 75 of 100.
- [ ] All of them, for three times 50 is more than there are :: Three times the odds is never three times the people here.
- [ ] About 67 :: That is what an odds ratio of 2 would do.
hint: Exponentiate first. The odds of 50 % are 1 to 1.
explain: Coefficient to odds ratio, odds ratio to odds, odds to a chance: three short steps, and only the last one speaks about patients.

--- v2
Two trials of one drug were both drawn by lot. The first reports an odds ratio of 2.0 without any regressor, the second 2.9 with ten blood values held fixed. What do you say?

- [ ] The drug worked better in the second trial. :: Perhaps. But the second number would be larger even with the same drug and the same people.
- [ ] The first trial is biased: it left out ten blood values that matter. :: The lot took care of them. Its number answers a question about patients who are not told apart.
- [x] They may well agree. Ask both for the average gain in points. :: That number does not depend on how much a model knows about people.
- [ ] Average the two, weighted by the number of patients. :: They measure different things, so their average measures nothing.
hint: What does a good regressor do to an odds ratio in a perfect experiment?
explain: An odds ratio belongs to a list of regressors. Without the same list on both sides there is nothing to compare.

--- v3
For which event is "about twice as likely" a fair translation of an odds ratio of 2?

- [x] A side effect that 2 of 100 people have :: 2 becomes 3.9 of 100, which is 1.96 times as many.
- [ ] Passing an exam that half of the class passes :: 50 becomes 67, which is 1.33 times as many.
- [ ] Voting, in a country where 80 of 100 do :: 80 becomes 89. Twice as many would be 160 of 100.
- [ ] Any of them, since the odds ratio does not depend on the base :: The odds ratio does not. The ratio of chances does.
hint: For small chances, odds and chances are nearly the same number.
explain: The translation is good below a few per cent and gets worse from there.

=== skill | logit.marginal-effects | Effects in points
practice: Switch the treatment on and off for every person, average the difference, and give it in points with an interval.
diagnostic: each person's gain, drawn against the chance without the treatment
risk: one gain told to everybody, although those near 0 and 100 % gain almost nothing

--- v1
Half of a town has a chance of 2 % without a treatment, the other half 50 %. The odds ratio is 4 for everybody. The gains are 5.5 and 30 points. For a person with the average chance of 26 % the gain would be 32. What is the average effect in this town?

- [ ] 32 points, the effect for the average person :: Nobody in this town has a chance of 26 %.
- [x] 18 points :: The average of 5.5 and 30. It is what the town would see if everybody were treated.
- [ ] 35 points, a quarter of the coefficient :: That is a ceiling, for a person who starts near one third.
- [ ] 30 points, as the others hardly count :: They are half of the town.
hint: Work out the gain of each person first, then average.
explain: The effect at the average and the average of the effects are different numbers on a curve. The second is the one that adds up to people.

--- v2
In a logit, each year of schooling has a coefficient of 0.40. What can you say about its effect on the chance, without knowing more?

- [ ] It is 40 points a year. :: A coefficient is not in points.
- [ ] It is 10 points a year, for everybody alike. :: That is the steepest place of the curve, near a chance of 50 %.
- [ ] Nothing at all, before the constant is known. :: The constant says where people stand. The ceiling holds wherever they do.
- [x] It is at most 10 points a year. :: The slope is 0.40 × p(1 − p), and p(1 − p) is never above one quarter. For most people it is less.
hint: How large can p(1 − p) be?
explain: Divide by four for the ceiling, then ask how far from 50 % the people are.

--- v3
A logit has a drug and an injury as regressors, and the coefficient of their product is zero. The drug's odds ratio is 4. Without the drug 1 of 100 uninjured and 4 of 100 injured patients get a blood clot. Does the drug add the same number of clots in both groups?

- [ ] Yes: the product of the two has a coefficient of zero. :: Zero there means the same odds ratio, and nothing more.
- [ ] Yes: the drug has one coefficient for everybody. :: One coefficient makes a different gain at every base.
- [ ] That cannot be said without the size of the groups. :: Their size decides the average, not the gain within each.
- [x] No: 3 more of 100 without an injury, 10 with one. :: 1 becomes 3.9, and 4 becomes 14.3.
hint: Apply the odds ratio to each base chance.
explain: No interaction in the log-odds is an interaction in points. Which of the two matters depends on what is being decided, and here it is clots.

=== skill | logit.classification | Judging yes-or-no verdicts
practice: Give the share of yeses first, then the four cells in people at the line that will be used.
diagnostic: the accuracy of "always no", and the area on new cases beside the one the chances promise
risk: a high accuracy that comes from the noes, or a precision carried to a place where yeses are rarer
after: logit.binary-links

--- v1
Of 10,000 payments 50 are fraud. A model flags 200, and 40 of them are fraud. Its accuracy is 98.3 %. A manager notes that flagging nothing would be right in 99.5 % and wants to drop the model. What do you answer?

- [ ] The manager is right: a model must beat the simplest rule in the shop. :: It must beat it on what matters, and nobody pays for right noes.
- [ ] Raise the line until its accuracy is above 99.5 %. :: Then it flags almost nothing, and the frauds go through.
- [x] It finds 40 frauds for 200 looks. Compare the two costs. :: That is the decision, and accuracy leaves the cost of a look and of a missed fraud out.
- [ ] The area under the ROC curve will show that the manager is wrong. :: The area says that frauds are ranked high. It does not say whether looking pays.
hint: What did the 200 looks buy?
explain: Accuracy counts a missed fraud and a needless look as the same mistake. Hardly any business does.

--- v2
In a clinic half of the patients are ill. A test finds 90 % of them and alarms 10 % of the healthy, so 90 of 100 positives are ill. The test moves to a screening bus, where 1 of 100 people is ill. How many of 100 positives are ill there?

- [ ] 90, for the test is the same :: The test is, and the people are not.
- [ ] 45 :: Halving has no reason here. Count 1,000 people instead.
- [x] 8 :: Of 1,000 people 9 ill and 99 healthy ones test positive.
- [ ] 1, as many as without a test :: The test does raise the share, from 1 to 8.
hint: Found and false alarms travel with the test. What does not?
explain: Precision belongs to a test and a population together. Ask where it was measured.

--- v3
A model of accidents has an area of 0.80 among all drivers and 0.66 among drivers aged 18 to 25. What follows?

- [ ] It works worse for the young and should not be used for them. :: Ask first which area its own chances would promise there. It may be exactly 0.66.
- [ ] The young group is too small for a fair comparison. :: Size makes an area uncertain and does not pull it down.
- [x] The young may just differ less from each other. :: Among all drivers, age alone separates many pairs. Within one age group that help is gone.
- [ ] The chances for the young are wrong. :: The area says nothing about the size of the chances. Look at the calibration.
hint: What would the area be among people who all have the same chance?
explain: An area measures how far apart people are as well as how good the model is. Compare models on the same people, never one model on two groups.

=== skill | logit.calibration | Probability calibration
practice: Compare the chances a model gives with what happens among new cases, and repair the level before anything else.
diagnostic: the calibration slope and the calibration curve on cases the model has not seen
risk: calibration shown on the sample that made the model, where the slope is always 1
after: logit.classification, logit.proper-scores

--- v1
A model for missed payments was fitted in one country. In another it sorts customers as well as before, but promises 8 % missed payments where 5 % are missed. What do you do first?

- [ ] Fit a new model on the new country alone. :: You would give up slopes that still work, for the sake of one wrong number.
- [ ] Multiply every chance by 5/8, so that the average is right. :: Odds can be scaled that way, chances cannot: the high ones would come out too low.
- [ ] Nothing, as long as the area under the ROC curve stays. :: The area never reads the level, and the chances are too high all the same.
- [x] Learn a new constant from some of the new customers and keep the slopes. :: The order travelled well. Only the level is off.
hint: What moved, the order or the level?
explain: A shift of the log-odds is one number. It takes few yeses to learn and leaves the order as it was.

--- v2
On new patients the calibration slope is 0.6, and the average chance is right. What does that tell you?

- [x] High chances are too high, low ones too low. :: The log-odds reach too far from the middle on both sides.
- [ ] The model sorts the patients badly, so the order cannot be trusted. :: The slope says nothing about the order.
- [ ] Every chance is too high. :: Then the average would be off as well.
- [ ] The outcome has become rarer. :: That would show in the average chance.
hint: The slope multiplies the log-odds.
explain: A slope below 1 is the mark of a model that learned too much from too few. Shrink its log-odds towards the middle.

--- v3
"On our 900 customers the calibration slope is exactly 1.00, so the chances can be trusted." What is wrong?

- [ ] With 900 customers a slope cannot be measured to two digits. :: Here it is 1.00 to the last digit, which is the clue.
- [x] On the sample that made it, every logit has a slope of 1. :: The fit forces it, so it says nothing about new customers.
- [ ] The slope should be 0, as for a residual, and not 1. :: The constant should be 0 and the slope 1, but on new cases.
- [ ] Nothing, 1.00 is the ideal value. :: It is the ideal value on customers the model has not met.
hint: Which customers were used for the fit?
explain: The first-order conditions of a logit make it honest at home. Measure the slope elsewhere.

=== skill | logit.random-utility | Random utility and choice among many
practice: Give every option an explained part and its own luck, fix one option as the zero, and report how shares move.
diagnostic: which numbers describe the option, which the traveller, and who wrote down those of the options not taken
risk: reading the sign of a coefficient as the direction in which a share moves
after: logit.binary-links, logit.binary-mle

--- v1
You study how 900 families choose among three schools. You know the distance of each school from each home, and the income of each family. How do both enter?

- [ ] Both with one coefficient each, the same for all three schools. :: Income adds the same to all three schools, and what is added to all leaves no trace.
- [ ] Both with a coefficient for each of the three schools. :: Three coefficients of income cannot be told from three others that are all larger by one.
- [ ] Only distance: income is no property of a school. :: Income can matter through how much rich and poor families like each school.
- [x] Distance with one coefficient, income with one for each of two schools. :: Distance differs between schools. Income does not, so it can only shift some schools against the third.
hint: Which of the two is the same number for all three options?
explain: Only differences between options can be seen. What is common to all options needs a coefficient for each option but one.

--- v2
Patients chose among three clinics. The recorded waiting time is a round number for the clinic visited and one of two standard values for the others. It has by far the largest z statistic. What do you look at?

- [ ] Whether waiting time should enter as a logarithm. :: The shape is not the trouble. The number was recorded in two ways.
- [ ] Whether the clinics belong in a nest. :: A nest will not repair a variable that knows the answer.
- [x] Who recorded the times of the clinics not visited. :: If the visited clinic's time comes from the patient, the variable tells you the choice.
- [ ] Nothing. A large z statistic is what one hopes for. :: A fit that is too good deserves the hardest questions.
hint: Could you name the clinic visited from the waiting times alone?
explain: Facts about options not taken always come from another source. A difference in the source is a sign that the choice has leaked into the data.

--- v3
"The coefficient of income is positive for the bus, measured against the train. So income raises the share of the bus." What is wrong?

- [ ] The coefficient should first be turned into an odds ratio. :: That gives the odds of bus against train, which is not a share either.
- [ ] Income needs the same coefficient for every option, and here it has several. :: Then it would have no effect at all.
- [x] The bus was compared with the train alone. :: A share rises only if its coefficient lies above the average of all options. The plane and the car may have much larger ones.
- [ ] Nothing, if the coefficient is significant. :: It says for sure that the bus gains on the train. The other options are not in it.
hint: Against whom is the bus compared?
explain: A coefficient compares two options. A share depends on all of them. Compute how each share moves.

=== skill | logit.irrelevant-alternatives | Independence of irrelevant alternatives
practice: Before a forecast, say from whom a new option will take its customers, and put near copies in one nest.
diagnostic: the shares that a model predicts after one option is added or removed
risk: a forecast in which a copy of one product wins its customers from everybody in proportion

--- v1
A town has a cinema, a theatre and a pool. You must forecast the visitors of a second cinema. Which model do you start from?

- [ ] McFadden's formula, with the first cinema's numbers for the second one. :: It would take the same percentage from the pool as from the first cinema.
- [ ] A yes-or-no logit for cinema against everything else. :: It cannot say how the two cinemas share their visitors.
- [ ] McFadden's formula with the income of the visitors added. :: Income helps, but two people of one income who love films still count as strangers to both cinemas.
- [x] A nested logit with both cinemas in one nest, for several values of λ. :: Most visitors of the new cinema will come from the old one, and λ says how many.
hint: Who will go to the second cinema?
explain: Relatives take from each other first. The nest puts that into the model, and λ is the number to be honest about.

--- v2
Three brands have 50 %, 30 % and 20 %. A model predicts that without the third they have 62.5 % and 37.5 %. What do you see?

- [ ] The customers of the third brand like the first one better. :: The model cannot know that. It would say the same whatever they like.
- [x] Both gained by the same factor, 1.25. :: One over 0.80 is 1.25, as McFadden's formula always has it. Whether the brands resemble each other did not enter.
- [ ] A nest of the first and the third brand. :: Then the first would have gained by a larger factor than the second.
- [ ] An error: shares cannot jump by as much as 12.5 points. :: They can. A fifth of the customers had to go somewhere.
hint: Divide each new share by the old one.
explain: Equal factors are the fingerprint of independence. Look for them before you believe a forecast.

--- v3
"The test did not reject independence, so we used the plain formula to forecast the second cinema." What is wrong?

- [ ] They should have used the 1 % level, which is stricter. :: Another level does not repair a test with the wrong size.
- [ ] The test needs at least four options, and here there are three. :: It can be computed with three. What it says is the trouble.
- [x] These tests often pass near copies, so a pass is weak evidence. :: Simulations found them unsatisfactory for applied work.
- [ ] Nothing. A test that does not reject supports the model. :: Not here, where common sense says that two cinemas are relatives.
hint: What would you say of the two cinemas without any test?
explain: Whether options resemble each other is something you know about the world. Put it in, and show how much it matters.

=== skill | logit.mixed-logit | Tastes that differ
practice: Report the spread of each taste beside its mean, the number of draws, and who takes from whom.
diagnostic: where the buyers of one product go without it, under one taste for all and under many
risk: a forecast in which buyers of the cheapest product turn to the dearest because it sells most

--- v1
With 50 draws the spread of a taste is 0.8, with 500 draws it is 1.3. What do you do next?

- [ ] Report 1.3, for 500 draws are plenty. :: Plenty for some models. Here the last step moved the number by more than half.
- [ ] Report the average of the two. :: Two numbers that are still moving have an average that means nothing.
- [ ] Keep 50 draws, if the likelihood is higher there than with 500. :: Heights computed with different draws cannot be compared like that.
- [x] Double the draws again until the estimates stand still. :: The number of draws belongs to your computer and not to the world. Its trace has to vanish.
hint: Too few draws lower the likelihood most where tastes are spread widely.
explain: The logarithm of a simulated chance is too low on average, and more so for wide spreads. So few draws make people look more alike than they are.

--- v2
Anna chose eight times. How does her likelihood come about in a mixed logit?

- [ ] Average each of the eight chances over the tastes, and multiply the eight averages. :: That gives Anna a new taste for every choice, and eight strangers are not Anna.
- [x] For each imagined taste multiply her eight chances, then average over the tastes. :: Anna keeps her taste while she chooses, and only you do not know it.
- [ ] Take the average taste and compute her eight chances with it. :: The chance of an average person is not the average of the chances.
- [ ] Use one choice at random, so that the choices are independent. :: It is just their dependence that shows her taste.
hint: What stays the same from one of her choices to the next?
explain: First the whole life of one imagined Anna, then the average over all the Annas she could be.

--- v3
Two models fit the shares of one town exactly. One sends the lost buyers of a cheap wine to the most sold wine, the other to a cheap neighbour. Which do you believe?

- [x] Neither yet. Look at second choices, or at other towns. :: Only a change in what is on offer shows who follows whom.
- [ ] The first, which needs fewer parameters for the same fit. :: Fewer parameters are a virtue when the fit says something. Here the fit is the same by construction.
- [ ] The one with the higher likelihood in this town. :: They are equal. One town's shares can be explained by either.
- [ ] The average of both. :: That is a third model, with no more evidence than the first two.
hint: What did either model see about people who switch?
explain: Shares of one market are silent about substitution. Everything a model says about it there comes from its form.

=== skill | logit.demand-inversion | Demand from market shares
practice: Turn shares into average worths first, then treat them as a regression whose price needs an instrument.
diagnostic: own-price elasticities, product by product, and the first stage of the price
risk: elasticities between −1 and 0, at which every seller would gain by asking more
after: logit.mixed-logit, iv2sls.two-stage-least-squares

--- v1
Two towns, one kind of tea. It has 10 % of the first town, where 60 % buy no tea, and 10 % of the second, where 30 % buy none. Buyers are alike within a town. Where is it worth more on average?

- [ ] In the first town, where it has a quarter of all tea sold :: It leads the other teas there, and yet most people prefer none at all.
- [x] In the second town :: log 0.10 − log 0.30 = −1.10, against −1.79 in the first.
- [ ] The same in both, as the shares are the same :: A share must be read against those who buy nothing.
- [ ] That cannot be said without the prices :: Prices say what the worth is made of. Its size follows from the shares.
hint: Compare its share with the share of those who buy nothing.
explain: Buying nothing is worth zero to everybody. It is the yardstick, and the distance to it is the logarithm of the ratio of shares.

--- v2
Half of the products in your table have an own-price elasticity between 0 and −1. What is the likeliest reason?

- [ ] Buyers hardly mind the price, and the sellers have not noticed. :: Half of all sellers would be giving money away, year after year.
- [ ] There is a great deal of competition among the products. :: Then buyers leave quickly, and elasticities are far below −1.
- [ ] The outside share was chosen too large. :: It moves the constant and hardly the coefficient of the price.
- [x] Good products are dearer, and the price got the credit for the quality. :: That pulls the price coefficient towards zero. Look for an instrument, or a stronger one.
hint: What do sellers do whose buyers stay when the price goes up?
explain: An elasticity above −1 is a message from the sellers, who know their buyers: the estimate is wrong.

--- v3
In some towns a product was not sold once, so its share is 0. A colleague drops these rows, because the logarithm does not exist. What is the danger?

- [ ] None: nothing at all can be learned from a zero. :: It says that the product was worth little there, which is news.
- [x] Only the towns where the product was lucky are left. :: At high prices only lucky products sell at all, so the price looks harmless.
- [ ] The standard errors grow, with fewer rows to learn from. :: They do, and it is the smaller trouble.
- [ ] The instruments become weak. :: They may or may not. The rows that are left are chosen by the error itself.
hint: Which rows survive, at a high price and at a low one?
explain: Dropping rows by the outcome selects on the error. Say how many zeros there were, use longer periods or larger towns, and look for a method made for zeros.

=== skill | logit.proper-scores | Proper scores
practice: Judge forecasts of a chance by a score that is smallest on average for whoever says what they believe.
diagnostic: the average log or squared charge on new cases, beside the charge of the plain share
risk: choosing the forecaster with the smaller average miss, which rewards exaggeration
after: logit.classification

--- v1
Two agencies say how likely each of 800 firms is to fail within a year. You will keep the better one. By which number do you choose?

- [ ] The average distance between the chance and what happened, a 0 or a 1 :: It is smallest for whoever pushes the chances to 0 and 1.
- [ ] The share of firms on the right side of one half :: Hardly any firm has a chance above one half, so both agencies score alike.
- [ ] The area under the ROC curve :: It only looks at the order. An agency whose chances are all ten times too high loses nothing.
- [x] The average log charge over the 800 firms :: On average nothing beats the true chance, and exaggeration is paid for.
hint: Which number is smallest, on average, for somebody who tells the truth?
explain: The log charge is strictly proper. The average miss is not, and the other two do not read the size of a chance.

--- v2
On 5,000 new cases model A pays an average log charge of 0.41 and model B pays 0.44. Giving everybody the plain share of yeses pays 0.42. What do you conclude?

- [ ] B is nearly as good as A: 0.03 is a small difference. :: B is worse than knowing nothing about the single case.
- [ ] Both know something, as both are below 0.5. :: There is no fixed mark. The plain share is what a score is compared with.
- [x] A adds a little to the plain share, B does harm. :: Below 0.42 there is something to learn, above it the chances mislead.
- [ ] Nothing: a log charge has no unit that one could read. :: It has one: the difference is what a purse loses at every bet.
hint: What does somebody pay who knows only the share?
explain: The charge of the plain share is the zero of the scale. Print it beside every score.

--- v3
"My chances miss by 0.31 on average and yours by 0.34, so mine are better." What is wrong?

- [ ] The difference of 0.03 is too small to matter in practice. :: Its size is not the trouble. The score itself rewards the wrong thing.
- [x] The average miss falls when chances are pushed to 0 and 1. :: It rewards exaggeration. Whoever believes in 60 % does better there by saying 100 %.
- [ ] A miss should be measured in per cent of the chance. :: A new unit would not make the score honest.
- [ ] Nothing, if both were judged on the same new cases. :: Fair cases do not repair an unfair score.
hint: What would you say under this score if you believed in 60 %?
explain: The expected miss is a straight line in the forecast, so its low point is always at an end. Use the squared or the log charge.

=== skill | logit.separation | Separation and few events
practice: Cross every regressor with the outcome before you fit, and count the yeses instead of taking their share.
diagnostic: a coefficient beyond 10 with a standard error in the hundreds
risk: dropping the strongest regressor because its p-value is near 1
after: logit.binary-mle

--- v1
None of 14 bank branches with a guard was robbed. Of 120 without a guard, 31 were. A logit gives the guard a coefficient of −19 with a standard error of 4,100. What do you report?

- [ ] "The guard has no significant effect, with a p-value of 0.996." :: The usual test fails exactly where an effect is very large.
- [ ] The model without the guard, which converges. :: That throws away the clearest pattern in the file.
- [x] The counts, Firth's estimate, and an interval from the height of its likelihood. :: All three are finite, and a reader can check the first by eye.
- [ ] An odds ratio of 0.00000001. :: That number is only the step at which the climb was stopped.
hint: Cross the guard with the robberies and look at the four counts.
explain: An empty cell leaves the likelihood without a top. Show the cell and use an estimate that has one.

--- v2
A log of the fit reads: step 8, −8.1; step 9, −9.1; step 10, −10.1. The log-likelihood is −51.97 at all three. What are you looking at?

- [ ] A slow climb that needs a larger number of steps. :: More steps only take the coefficient further out.
- [ ] Two regressors that are nearly the same, so that neither can be pinned down. :: They would blow up standard errors, but the estimate would settle.
- [ ] A bug in the second derivative. :: Newton does the right thing here. There is no top to find.
- [x] A hill that is flat for ever on one side. :: Equal steps at an equal height mean that the regressor separates yes from no.
hint: Near a top Newton's steps shrink fast. Do these?
explain: Under separation each step adds about the same amount and the height no longer changes.

--- v3
"Only 1 % of our 300,000 customers cancel, so we corrected the coefficients for rare events." What is wrong?

- [ ] The correction should be used only below a share of 0.1 %. :: No share is the mark. What counts is how many yeses there are.
- [ ] They should have balanced the sample first. :: That makes every chance false and corrects no bias.
- [x] With 3,000 yeses the bias is far below the standard error. :: It is about one over twice the number of yeses.
- [ ] Nothing: rare events always bias the coefficients of a logit. :: Few yeses do. Three thousand are not few.
hint: Turn the share into a number of yeses.
explain: Rare is not a problem, few is. Ten yeses need care in a sample of any size.
