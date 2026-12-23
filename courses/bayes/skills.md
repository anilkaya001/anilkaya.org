=== skill | bayes.updating | Updating a belief
practice: State the prior as data you did not collect, print what it is worth in observations, and show the answer under a second prior.
diagnostic: the worth of the prior beside the sample size, and the distance between prior and estimate in units of their joint spread
risk: a prior that counts the same data twice, or that rules out the truth
after: mle.likelihood

--- v1
A new clinic has treated 12 patients and none had a complication. Hundreds of similar clinics see a rate near 2 % and hardly differ from each other. What do you report for the new clinic?

- [ ] 0 %, as its own twelve patients show. :: Twelve patients would show no complication in 78 % of cases even at a rate of 2 %.
- [ ] Nothing, until the first complication has come. :: Waiting for one is a rule that bends the data. What is known already can be said now.
- [x] Close to 2 %, with the other clinics as a prior that you name. :: They say a great deal here and the twelve patients very little. Print what the prior is worth in patients.
- [ ] 1 %, halfway between its own rate and that of the others. :: Halfway is right only when the prior is worth as much as the data. Here it is worth far more.
hint: How often would twelve patients be fine at a rate of 2 %?
explain: Clinics that hardly differ make a strong prior. Its worth in patients says how strong, and it dwarfs twelve.

--- v2
The prior for an effect is centred on 0 with a spread of 1. The estimate is 4.2 with a standard error of 0.5. The software prints a posterior of 3.36, give or take 0.45. What do you look at first?

- [x] The distance between prior and estimate. :: It is 4.2 over the root of 1² + 0.5², or 3.8. Under this prior such an estimate comes up once in 6,000 cases.
- [ ] The width: 0.45 is smaller than the standard error. :: The width shrinks whatever the data say. It cannot warn you.
- [ ] The digits: 3.36 claims more than anybody can know. :: Rounding does not touch the problem.
- [ ] Nothing: 3.36 is the precision-weighted average. :: It is right if both bells are right, and here at least one is not.
hint: How far apart are the two, measured in their joint spread?
explain: Check the distance before you average. When prior and data disagree this much, one of them is wrong, and the average hides it.

--- v3
"We estimated the prior from our 60 shops. Then we updated it with the same 60 shops, and the interval for the mean became much narrower." What is wrong?

- [ ] Sixty shops are too few to build a prior. :: The number is not the matter. The same 60 would be wrong if they were 6,000.
- [ ] A prior has to come from an expert, not from data. :: Earlier or other data make an excellent prior. These were the same data.
- [ ] Nothing: a prior always makes an interval narrower. :: It may, when it brings news. Here there is none.
- [x] Every shop was counted twice. :: A prior holds what you knew apart from these data. So the interval claims more than was seen.
hint: Where did the second 60 observations come from?
explain: Prior and likelihood are multiplied as if they were separate evidence. Use the same data for both and one shop counts as two.

=== skill | bayes.credible-intervals | Credible and confidence intervals
practice: Say which promise the interval makes: for every truth over many samples, or for this sample under a prior that you name.
diagnostic: whether the parameter has an edge, and how many standard errors away from it the estimate lies
risk: reading a 95 % confidence interval as a 95 % chance

--- v1
You estimate which share of pay differences comes from the firm. The estimate is −3 %, with a standard error of 2. A share cannot be negative. What do you print?

- [ ] −3 % with the interval −7 to 1, and no further word. :: The interval keeps its promise over many samples, but most of what it lists is impossible.
- [x] The estimate, and both kinds of interval. :: Readers see the raw number and also what it leaves open. The credible interval starts at 0 and names its prior.
- [ ] 0 %, with the usual interval cut off below zero. :: Over many samples it keeps its promise. But 0 to 1 looks precise, and only an unlucky estimate made it short.
- [ ] Nothing, as a negative share shows that the method failed. :: Estimates of small shares are often negative by chance.
hint: What do you know about the share before you look at any data?
explain: The edge is knowledge, and the credible interval uses it. The raw estimate still belongs on the page, because it shows how far the data went.

--- v2
A machine made 300 parts without a fault. Engineer A writes: "the 95 % upper confidence limit is 1 %". Engineer B writes: "from a flat start, I give 95 % to rates below 1 %". How do you read the two?

- [ ] A is right. B treats a fixed rate as if it were random. :: B uses probability for what is not known, and says so by naming the start.
- [ ] B is right. A speaks about samples that nobody drew. :: That is what a promise about a method has to do, and it is true.
- [ ] They say the same thing in different words. :: Change the prior and B's number moves. A's does not.
- [x] Same number, and only B gives a chance for the rate. :: B's chance rests on the flat start. A speaks about samples that such a rate would produce.
hint: Which of the two changes when a different prior is named?
explain: Agreement in numbers is common, and agreement in meaning is not. A promises something about the method, B about this rate given a prior.

--- v3
"The 95 % confidence interval for the effect is 0.2 to 7.8. So there is only a 5 % chance that the effect lies outside." What is wrong?

- [x] The 5 % are about samples, not about this effect. :: They count the samples in which such intervals miss. For a chance about the effect you need a prior, and must name it.
- [ ] It should say 2.5 %, as an interval has two sides. :: Each side has 2.5 %. The trouble is what the per cent are about.
- [ ] The interval is far too wide for any conclusion. :: It is wide, and that has nothing to do with the sentence.
- [ ] Nothing, if the sample was drawn at random. :: A random sample gives the interval its promise about the method, and no more.
hint: What changes from sample to sample: the effect or the interval?
explain: Turning a promise about a method into a chance for a parameter is the most common mistake in reading intervals. With much data, no edge and a smooth prior the numbers agree, but the step still has to be made.

=== skill | bayes.prior-regression | Priors on coefficients
practice: Draw data from the prior before you fit, and state its spread in units of the outcome.
diagnostic: what the prior alone expects of the outcome: its range, its sign and its R²
risk: calling a prior uninformative because its spread is large

--- v1
Twenty firms, eight traits, one outcome: the monthly energy bill, about 900 euros. Least squares returns coefficients of plus and minus 600. You must predict the bill of a new firm. What do you do?

- [ ] Drop traits until every one left is significant. :: With twenty firms this search keeps the lucky traits, and their coefficients are too large.
- [ ] Take a flat prior, to keep your own views out of it. :: That is least squares again, with its plus and minus 600.
- [x] Take a prior that lets a trait move the bill by about 100 euros. :: That is for one standard deviation of the trait. Everybody knows as much about bills, and it stops the coefficients from cancelling each other out.
- [ ] Predict 900 euros for every firm, whatever its traits. :: Better than least squares, perhaps, but it throws away what the traits do say.
hint: Which sizes of a coefficient would you have believed before you saw the data?
explain: With few rows and many columns, a sentence about size is worth many rows. State it in euros and let the data work within it.

--- v2
You model the logarithm of wages with ten standardised traits, and give each coefficient a normal prior with a spread of 10. You draw imagined workers from this prior. Two ordinary ones differ by 30 in log wages. What do you do?

- [ ] Go on: the data will correct it. :: For the estimates perhaps. For comparing models it will not, and with few data for neither.
- [ ] Make the spread larger, and the prior less informative. :: The imagined wages would become even more absurd.
- [ ] Drop the logarithm, which makes the numbers so strange. :: The logarithm is fine. The prior is not.
- [x] Shrink the spread to about 0.2, and draw again. :: A gap of 30 in logs is a factor of ten trillion. No such workers exist.
hint: What does a difference of 30 in logarithms mean in money?
explain: A prior is easier to judge by the data it expects than by its spread. If its imagined world is impossible, so is the prior.

--- v3
"We put the same penalty on every raw coefficient: income in dollars, age in years, and a dummy for city. City shrank to nothing, so city life does not matter." What is wrong?

- [x] The penalty depends on the units. :: A dummy needs a large coefficient to do the same work, so it was hit hardest. Measure income in cents and its coefficient escapes almost free.
- [ ] The penalty was too strong, and a weaker one would show the effect. :: A weaker one shrinks less, and the comparison of the three stays unfair.
- [ ] Dummies must never be penalised at all. :: They can be, once every column stands on the same scale.
- [ ] Nothing: all three carried the same penalty. :: The same number is not the same belief when the units differ.
hint: What happens to a coefficient when you change dollars into cents?
explain: A common spread is a common belief only in common units. Standardise the columns, or give each coefficient a spread that makes sense for it.

=== skill | bayes.model-evidence | Evidence and model averaging
practice: Print the odds for several prior spreads, and average over the models that you cannot tell apart.
diagnostic: how the verdict moves when the spread of the prior is three times smaller or three times larger
risk: a very wide prior on the coefficient under test

--- v1
Two models of electricity demand come out with odds of 3 to 1. You need one forecast for next winter, with an interval. What do you do?

- [ ] Use the better model and forget the other. :: You would act as if a chance of one in four were nothing.
- [x] Mix the two forecasts, three parts to one. :: The interval comes from the mixture too, so the doubt between the models shows in its width.
- [ ] Use the larger model, which leaves out less. :: Size is not a reason. The evidence has already charged for it.
- [ ] Use the one with the narrower interval, and say so. :: Narrow is not right. It leaves out the doubt about the model.
hint: What are the two probabilities if the odds are 3 to 1?
explain: Odds of 3 to 1 are weights of 0.75 and 0.25. Averaging the forecasts keeps both, and the interval says honestly how far apart they are.

--- v2
A coefficient has a t statistic of 2.1. These are the odds for an effect under four priors.

| Spread of the prior, in standard errors | 1 | 3 | 10 | 30 |
|---|---|---|---|---|
| Odds for an effect | 2.1 | 2.3 | 0.9 | 0.3 |

What do you report?

- [x] All four, since the verdict turns with the prior. :: It turns inside a range of priors that sensible people hold. So these data do not decide the question.
- [ ] 2.3 to 1 for an effect, the strongest of the four. :: Choosing the prior by its result is a search, and the reader must know of it.
- [ ] 0.3 to 1, from the prior that is most neutral. :: The widest prior bets on enormous effects. That is not neutral.
- [ ] An effect: the t statistic is well above 1.96. :: At its best this t is worth less than 3 to 1.
hint: Does the verdict survive when the spread changes?
explain: When the answer depends on the spread, the spread is the news. Show the range and say that the data are not strong enough to end the argument.

--- v3
"The data favour no effect by 40 to 1. To keep our own views out of it, we gave the coefficient a normal prior with a spread of 1,000." What is wrong?

- [ ] Odds of 40 to 1 are too weak to conclude anything. :: They would be strong, if they came from the data.
- [ ] The prior should be flat, to say nothing at all. :: A flat prior is this mistake taken to its end.
- [x] The prior bets on effects near 1,000, and its width wrote the result. :: Any normal estimate looks like none beside that. Ten times wider, and the odds are 400 to 1, with the same data.
- [ ] Nothing: so wide a prior has no influence. :: On an estimate, hardly any. On the odds between two models, all of it.
hint: What would the odds be with a spread of 10,000?
explain: Odds compare two bets. A model that bets on huge effects loses against zero whenever the effect is of ordinary size.

=== skill | bayes.samplers | Samplers
practice: Test the sampler on a hill whose averages you know, count refused steps as entries, and report effective draws.
diagnostic: the share of accepted steps and the effective sample size, read together
risk: ten thousand entries in a diary that are worth thirty draws

--- v1
A posterior has 40 smooth coefficients, and many of them trade off against each other. Which sampler do you reach for?

- [ ] Metropolis, moving all 40 at once with steps tuned for one. :: In 40 dimensions such steps are refused nearly always.
- [ ] Gibbs, one coefficient at a time, which is never refused. :: On narrow ridges each draw moves by a hair.
- [ ] A grid with 20 points for each coefficient. :: That makes 20 to the power of 40 points.
- [x] Hamilton, since the slope shows where the ridges run. :: Let it set its own path length, and it stops neither too early nor too late.
hint: Which of them knows where the ridge runs?
explain: The slope is the one thing that tells a walker the direction of a ridge. With smooth coefficients it can be had automatically, so use it.

--- v2
A Metropolis run of 20,000 steps reports: accepted 98 %, effective sample size 90. What do you do?

- [x] Make the steps longer, so that fewer are accepted. :: Go on until about a third are. The walker then covers ground, and each step is worth more.
- [ ] Nothing: 98 % of the steps succeed. :: It means that the walker proposes places right next door.
- [ ] Make the steps shorter, so that all of them are accepted. :: The walk would get nowhere even more slowly.
- [ ] Run 20,000 more steps with the same length. :: That buys 90 more draws. Longer steps can buy thousands.
hint: How far does a walker get whom nobody ever refuses?
explain: Acceptance is not the goal. Effective draws are, and they are most plentiful when a fair share of the steps is refused.

--- v3
"We kept every 50th draw, so that the draws are independent and our averages more precise." What is wrong?

- [ ] It should have been every 10th draw. :: Any thinning throws information away.
- [x] Thinning saves storage, not error. :: The average of all draws is the average of 50 thinned ones, and it cannot wobble more than they do.
- [ ] The first 50 draws should have been dropped instead. :: Dropping the way up is sensible, but it has nothing to do with this claim.
- [ ] Nothing: independent draws beat dependent ones. :: One for one, yes. But 49 of 50 were thrown away for it.
hint: Write the full average as an average of fifty thinned averages.
explain: Dependence makes each extra draw worth less, but not less than nothing. Keep them all if you can store them, and report how much they are worth.

=== skill | bayes.chain-diagnostics | Chain diagnostics
practice: Send four walkers from far apart, cut every diary in two, and ask for an R-hat below 1.01 and 400 effective draws.
diagnostic: the rank-based R-hat and the effective sample size of every number that is printed
risk: a chain that looks calm because it never went where the trouble is

--- v1
A model of 60 small firms has an $\hat R$ of 1.04 for the spread between firms and 1.00 for all else. Each firm has few data. What do you do first?

- [ ] Report the results: 1.04 is below 1.1. :: Half a chain is then worth about 13 draws. That is no basis for a 95 % interval.
- [ ] Run the same model fifty times longer. :: A walker who is thrown out of the neck will be thrown out fifty times as often.
- [x] Rewrite the effects as spread times a standard normal. :: With few data in each firm this turns the funnel into a round hill.
- [ ] Drop the smallest firms, which make the spread so hard to find. :: They are part of the question, and the funnel stays without them.
hint: Which shape does a spread and the effects it governs make together?
explain: A stubborn spread is the mark of a funnel. Other coordinates cure it, and more steps do not.

--- v2
Four chains give a posterior average with an effective sample size of 2,300. For the upper end of the 95 % interval it is 45. You want to print the interval. What does this tell you?

- [ ] Everything is fine: 2,300 is far above 400. :: That is the worth for the centre. The interval lives in the tails.
- [ ] The average is wrong as well. :: The centre is well explored. A poor tail does not spoil it.
- [ ] The interval should end where the chains have been. :: That would hide the doubt in place of measuring it.
- [x] Its upper end rests on 45 looks into the tail. :: So its last digits are noise. The ends of an interval need their own count.
hint: Where do the walkers spend few of their days?
explain: Effective draws belong to a number, not to a chain. Check the count for every quantity that you print, and for the ends of an interval most of all.

--- v3
"To save time we started all four chains at the top of the hill. $\hat R$ was 1.00 after 500 steps, so they have converged." What is wrong?

- [x] Chains that start together agree from the first step. :: They agree whether or not they have seen the hill. The comparison only works if they had to find each other.
- [ ] Four chains are too few to say anything about convergence. :: Four are the usual minimum. The trouble lies in where they began.
- [ ] 500 steps are never enough, wherever a chain begins. :: On an easy hill they can be plenty.
- [ ] Nothing: a good start is a head start. :: It is, and it also switches the alarm off.
hint: When would diaries from one place differ?
explain: The measure asks whether walkers from different places end up in the same crowd. Start them farther apart than you expect the hill to reach.

=== skill | bayes.partial-pooling | Partial pooling
practice: Plot rates against size, find the spread that chance leaves over, and print the raw figure, its weight and the pulled figure side by side.
diagnostic: the error against data that were held back, for no pull, for full pull and for the pull you chose
risk: a crowd that is not one, or a pulled figure that is read as a verdict on a single place
after: bayes.updating

--- v1
A parcel firm rates 500 drivers by their share of late deliveries. The ten best have made 12 to 30 deliveries each. The typical driver has made 900. What do you do?

- [ ] Give the ten best their bonus. The figures are correct. :: It would go to those who drove least.
- [x] Pull each share towards the average driver. :: More strongly where there are few deliveries. Twenty of them then say little, and nobody is thrown out.
- [ ] Drop every driver with fewer than 100 deliveries. :: The cut is arbitrary, and a driver with 101 is still measured badly.
- [ ] Rank by the number of late deliveries, not by the share. :: Those who drive least win again.
hint: How many late parcels do you expect in twenty deliveries by luck alone?
explain: The share of twenty deliveries wobbles far more than drivers differ. The pull weighs each record by what it can tell.

--- v2
Sixty clinics have scores with a variance of 5. The average chance variance of a score is 3. One clinic lies 6 points above the average, with a standard error of 2. What is its pulled score?

- [ ] 6 points above, as its own score is the best evidence. :: The other 59 clinics are evidence too: they say how rare such a clinic is.
- [ ] 3.3 points above. :: That uses the variance of 5, which still contains chance.
- [ ] 2.4 points above. :: That is the share of a clinic with an average chance error. This one is measured less well.
- [x] 2 points above. :: The clinics truly differ with a variance of 5 − 3 = 2, so this one keeps 2/(2 + 4), a third.
hint: First take chance off the scatter. Then compare what is left with this clinic's own error.
explain: The spread of the crowd is what remains after chance is taken off. Each clinic then keeps its own share of the distance.

--- v3
Forty schools are pooled. The one school with a special mathematics programme is pulled from +9 to +3, and its head calls that unfair. When is the complaint justified?

- [ ] Never: pulled figures have smaller errors. :: They have a smaller sum of errors. The error of this one school may well be larger.
- [ ] Always, as the pull biases every figure. :: Every figure is biased, and the errors are smaller all the same.
- [x] If the programme set the school apart before anybody saw the scores. :: Then the other 39 are not its crowd, or the target of the pull must contain the programme.
- [ ] If the score is just as high again next year. :: Then the weight of the school grows by itself. That is no fault in this year's figure.
hint: What did you claim when you put the 40 schools into one crowd?
explain: Pooling says that, before the scores, any school could have been any other. A trait that was known in advance breaks that claim, and belongs in the target.

=== skill | bayes.ranking | Rankings
practice: Ask what the list is for, give each place its chance to lie beyond the line, and print an interval for every rank.
diagnostic: the reliability of the figures, and the share of pairs that can be put in order
risk: a list whose ends were chosen by luck, and a programme that takes the credit for the way back
after: bayes.partial-pooling

--- v1
An airline sends the 20 crews with the most complaints to a course. Next year their complaints fall by a third. What may the airline conclude?

- [x] Little, since crews chosen for a bad year improve anyway. :: Their pulled figures say by how much. Only what goes beyond that is the course.
- [ ] The course works, at least for crews with many complaints. :: A fall was to be expected without any course.
- [ ] The course does nothing, and the whole fall is luck. :: The fall may hold luck and effect together. These figures cannot part them.
- [ ] Complaints are too noisy to be used for anything. :: Noise is a reason to pull them, not to throw them away.
hint: Why were these 20 crews chosen, and not others?
explain: The bottom of a list is part quality and part bad luck. The luck does not come back next year. Compare with the pulled figure, or with crews just above the cut.

--- v2
School scores have a reliability of 0.6. A ministry names the worst 5 % by score. How many of the named schools are truly among the worst 5 %?

- [ ] About 95 %, as the list is 5 % long. :: No error rate of 5 % was asked for. The 5 % is the length of the list.
- [x] A little fewer than half. :: It is 47 %. The others are bad too, but not that bad.
- [ ] About 60 %, the reliability. :: That is the share of the scatter which is true, not the share of the names which are right.
- [ ] About 5 %, no better than chance. :: The scores do carry information: the named are far below average as a group.
hint: Many schools lie close to the cut, and few lie far below it.
explain: Lists about extremes are much less reliable than the figures behind them. At a reliability of 0.9 it would still be only 74 %.

--- v3
Two offices watch 90 banks. One names the ten with the lowest scores. The other names those whose chance to lie below the legal limit is above 95 %. Which list would you defend in court?

- [ ] The first, whose length was fixed before anybody saw a score. :: It has ten names even if all 90 banks are sound.
- [ ] The first, which uses no model and no prior. :: It uses one without saying so: that every score is free of luck.
- [ ] Either one: both name the same banks. :: A small bank with one wild year is on the first list and not on the second.
- [x] The second, since it states a risk for every name. :: Each name comes with its chance of being wrong. The list can also be empty, which is a finding.
hint: What does each list say if every bank is sound?
explain: A place in an order is no evidence of a fault. The chance to lie below the limit is, and it says how sure you are.

=== skill | bayes.moving-parameters | Parameters that move
practice: Let the parameter take steps, learn how large they are, and print the number of observations that the belief is worth.
diagnostic: the forecast record of slow and of fast forgetting, on recent years as well as on all
risk: old data that make a belief look sharp, or a step that is set to zero because its best estimate is zero
after: bayes.updating

--- v1
A bank has 20 years of data on defaults and reports a very narrow interval for today's rate. In a model where the rate moves, a new year has a settled weight of 0.25. What do you tell the bank?

- [ ] The interval is right: 20 years are a lot of data. :: They are, if the rate has stood still for 20 years.
- [ ] Use the last four years and throw the others away. :: Older years still count, with weights that fade. A hard cut wastes them.
- [x] The belief is worth four years, so its error is over twice as large. :: One over 0.25 is four, and the root of 20/4 is 2.2.
- [ ] The error is five times as large. :: Five is the ratio of the observations. Errors go with the root.
hint: What is a belief worth that gives each new year a quarter?
explain: When the truth moves, a belief is worth 1/K observations. The standard error follows from that number and not from the length of the file.

--- v2
A forecasting model gives each new month a weight of 2 %, which was learned in calm years. Now a crisis begins, and for a year all forecasts miss on the same side. What do you do?

- [x] Let the steps become larger. :: Misses on one side, month after month, are the mark of a belief that forgets too slowly.
- [ ] Keep the weight, which was estimated on a long sample. :: The sample was calm. It never had to learn quickly.
- [ ] Raise the variance of the noise: the misses are large. :: That would lower the weight. Noise misses on both sides, and these do not.
- [ ] Delete everything before the crisis. :: That is forgetting with an axe. Larger steps do it with a dial.
hint: Would pure noise miss on the same side twelve times?
explain: The size of the misses speaks about noise, and their order speaks about steps. A run on one side says that the level has moved and the belief has not.

--- v3
A model with a hidden volatility beats GARCH by 40 points of the forecast record over 2,000 days. Thirty-five of these points come from three days. What do you do next?

- [ ] Take the winner: 40 points are overwhelming. :: They are, about three days. The other 1,997 hardly spoke.
- [x] Give both models fat-tailed shocks, and compare again. :: Three days that decide everything point to the tails.
- [ ] Remove the three days from the sample, and compare again. :: They happened, and they are the days that matter most for risk.
- [ ] Average the two models with equal weights. :: After 40 points the data have chosen. The question is what they have chosen.
hint: What did the loser lack on those three days?
explain: Split a lead over the days before you believe the story behind it. If it comes from a few surprises, the cure may be another kind of shock and not another kind of volatility.

=== skill | bayes.decisions | Decisions
practice: Write down what each mistake costs, average the cost of every action over predictive draws, and take the cheapest.
diagnostic: what the rule would have cost in the past, beside the cost of acting on the best guess
risk: a best guess handed to someone whose costs lean to one side, or a quantile computed as if the parameters were known
after: bayes.credible-intervals

--- v1
A blood bank loses nine times as much from a unit that is missing as from a unit that expires. You have predictive draws of next week's need. What should it order?

- [ ] The average of the draws, their best guess. :: It would run short about half of the time, at nine times the price.
- [ ] Nine times the average, to match the costs. :: The ratio of the costs sets a probability, not a multiple of the need.
- [ ] The number that 95 % of the draws do not exceed, as is usual. :: That level belongs to intervals. Here the costs choose the level.
- [x] The number that 90 % of the draws do not exceed. :: Nine over nine plus one.
hint: Move the order up by one unit. When does that help, and when does it hurt?
explain: At the best order the chance of being short, times nine, equals the chance of being over, times one. That happens at the 90 % point.

--- v2
You fit a Poisson model to accidents in 300 plants. In the data 40 % of the plants have none. In new data sets drawn from the posterior the share lies between 8 % and 15 %. What follows?

- [ ] The sampler has not converged yet. :: Bad chains would show in their diaries. This is a clean draw from a model that does not fit.
- [ ] The average number of accidents is estimated wrongly. :: It can be right while the zeros are wrong. The model was fitted to the average.
- [x] The model cannot make that many zeros. :: Change it if zeros matter for the decision. The check says where it is wrong, and the use says whether that counts.
- [ ] Nothing, if the model had the best marginal likelihood. :: That ranks the models on the table. All of them may be poor.
hint: Could this model have produced the data in your hand?
explain: Drawn data are what the model thinks the world looks like. A feature that they never show is a feature that the model cannot explain.

--- v3
From ten years of losses an insurer computes a reserve that should last in 99 of 100 years, using the best-fitting bell. The yearly losses really follow a bell. What happens?

- [x] It fails more often, since two numbers were only estimated. :: With ten years it fails about once in 37. The average and the spread were used as if they were known.
- [ ] It lasts in 99 of 100 years, as its shape is right. :: That would need the true average and the true spread. Ten years do not give them.
- [ ] It fails less often: estimates from few years are cautious. :: They are as often too low as too high, and too low costs more.
- [ ] That depends only on the prior. :: No prior was used, and the gap is there all the same.
hint: Which two numbers did the computation take for certain?
explain: Average over what the two numbers may be. The bell becomes a curve with fatter tails, and the reserve from that curve lasts as often as it says.
