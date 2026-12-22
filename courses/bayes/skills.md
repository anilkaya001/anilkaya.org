=== skill | bayes.updating | Updating a belief
practice: State the prior as data you did not collect, print what it is worth in observations, and show the answer under a second prior.
diagnostic: the worth of the prior beside the sample size, and the distance between prior and estimate in units of their joint spread
risk: a prior that counts the same data twice, or that rules out the truth
after: mle.likelihood

--- v1
A new clinic has treated 12 patients and none had a complication. Hundreds of similar clinics see a rate near 2 % and hardly differ from each other. What do you report for the new clinic?

- [ ] 0 %, since that is what its own record shows. :: Twelve patients would show no complication in 78 % of cases even at a rate of 2 %.
- [x] A figure close to 2 %, with the similar clinics as a prior and its worth in patients printed. :: They say a great deal here and the twelve patients very little.
- [ ] Nothing, until the clinic has had a complication. :: Waiting for one is a rule that bends the data. What is known already can be said now.
- [ ] 1 %, the average of its own rate and that of the others. :: Halfway is right only when the prior is worth as much as the data. Here it is worth far more.
hint: How often would twelve patients be fine at a rate of 2 %?
explain: Clinics that hardly differ make a strong prior. Its worth in patients says how strong, and it dwarfs twelve.

--- v2
The prior for an effect is centred on 0 with a spread of 1. The estimate is 4.2 with a standard error of 0.5. The software prints a posterior of 3.36, give or take 0.45. What do you look at first?

- [ ] The width: 0.45 is smaller than the standard error, so the prior helped. :: The width shrinks whatever the data say. It cannot warn you.
- [x] The distance: 4.2 over the root of 1² + 0.5² is 3.8, so prior and data do not fit together. :: Under this prior such an estimate comes up once in 6,000 cases.
- [ ] The number of digits, since 3.36 looks too exact. :: Rounding does not touch the problem.
- [ ] Nothing: a precision-weighted average is always the right answer. :: It is right if both bells are right, and here at least one is not.
hint: How far apart are the two, measured in their joint spread?
explain: Check the distance before you average. When prior and data disagree this much, one of them is wrong, and the average hides it.

--- v3
"We estimated the prior from our 60 shops. Then we updated it with the same 60 shops, and the interval for the mean became much narrower." What is wrong?

- [ ] Sixty shops are too few for a prior. :: The number is not the matter. The same 60 would be wrong if they were 6,000.
- [x] The same shops were counted twice, so the interval claims more than was seen. :: A prior holds what you knew apart from these data.
- [ ] A prior must come from an expert and not from data. :: Earlier or other data make an excellent prior. These were the same data.
- [ ] Nothing: every prior makes an interval narrower. :: It may, when it brings news. Here there is none.
hint: Where did the second 60 observations come from?
explain: Prior and likelihood are multiplied as if they were separate evidence. Use the same data for both and one shop counts as two.

=== skill | bayes.credible-intervals | Credible and confidence intervals
practice: Say which promise the interval makes: for every truth over many samples, or for this sample under a prior that you name.
diagnostic: whether the parameter has an edge, and how many standard errors away from it the estimate lies
risk: reading a 95 % confidence interval as a 95 % chance

--- v1
You estimate which share of pay differences comes from the firm. The estimate is −3 %, with a standard error of 2. A share cannot be negative. What do you print?

- [ ] −3 % with the interval −7 to 1, and no further word. :: The interval keeps its promise over many samples, but most of what it lists is impossible.
- [x] The estimate, the usual interval, and a credible interval that starts at 0 and names its prior. :: Readers see the raw number and also what it leaves open.
- [ ] 0, with an interval from 0 to 1. :: Cutting the usual interval at 0 makes it look precise. It is not a 95 % statement of either kind about this sample.
- [ ] Nothing, because a negative share shows that the method failed. :: Estimates of small shares are often negative by chance.
hint: What do you know about the share before you look at any data?
explain: The edge is knowledge, and the credible interval uses it. The raw estimate still belongs on the page, because it shows how far the data went.

--- v2
A machine made 300 parts without a fault. Engineer A writes: "the 95 % upper confidence limit is 1 %". Engineer B writes: "from a flat start, I give 95 % to rates below 1 %". How do you read the two?

- [ ] A is right and B is wrong, because the rate is not random. :: B uses probability for what is not known, and says so by naming the start.
- [x] The numbers agree, and only B's sentence gives a chance for the rate. It rests on the flat start. :: A speaks about samples that such a rate would produce.
- [ ] They say the same thing in different words. :: Change the prior and B's number moves. A's does not.
- [ ] B is right and A is wrong, because only B saw the data. :: Both used the same 300 parts.
hint: Which of the two changes when a different prior is named?
explain: Agreement in numbers is common, and agreement in meaning is not. A promises something about the method, B about this rate given a prior.

--- v3
"The 95 % confidence interval for the effect is 0.2 to 7.8. So there is only a 5 % chance that the effect lies outside." What is wrong?

- [ ] The interval is too wide for any conclusion. :: It is wide, and that has nothing to do with the sentence.
- [ ] It should say 2.5 %, because there are two sides. :: Each side has 2.5 %. The trouble is what the per cent are about.
- [x] The 5 % counts samples in which such intervals miss, and says nothing about this effect by itself. :: For a chance about the effect you need a prior, and must name it.
- [ ] Nothing, if the sample is random. :: A random sample gives the interval its promise about the method, and no more.
hint: What changes from sample to sample: the effect or the interval?
explain: Turning a promise about a method into a chance for a parameter is the most common mistake in reading intervals. With much data, no edge and a smooth prior the numbers agree, but the step still has to be made.

=== skill | bayes.prior-regression | Priors on coefficients
practice: Draw data from the prior before you fit, and state its spread in units of the outcome.
diagnostic: what the prior alone expects of the outcome: its range, its sign and its R²
risk: calling a prior uninformative because its spread is large

--- v1
Twenty firms, eight traits, one outcome: the monthly energy bill, about 900 euros. Least squares returns coefficients of plus and minus 600. You must predict the bill of a new firm. What do you do?

- [ ] Drop traits until every one left is significant. :: With twenty firms this search keeps the lucky traits, and their coefficients are too large.
- [x] Take a prior that lets one standard deviation of a trait move the bill by about 100 euros. :: It says what everybody knows about bills, and it stops the coefficients from cancelling each other out.
- [ ] Take a flat prior, to stay neutral. :: That is least squares again, with its plus and minus 600.
- [ ] Predict 900 euros for every firm. :: Better than least squares, perhaps, but it throws away what the traits do say.
hint: Which sizes of a coefficient would you have believed before you saw the data?
explain: With few rows and many columns, a sentence about size is worth many rows. State it in euros and let the data work within it.

--- v2
You model the logarithm of wages with ten standardised traits, and give each coefficient a normal prior with a spread of 10. You draw imagined workers from this prior. Two ordinary ones differ by 30 in log wages. What do you do?

- [ ] Go on: the data will correct it. :: For the estimates perhaps. For comparing models it will not, and with few data for neither.
- [x] Make the spread much smaller, near 0.2, and draw again. :: A gap of 30 in logs is a factor of ten trillion. No such workers exist.
- [ ] Make the spread larger, so that it is less informative. :: The imagined wages would become even more absurd.
- [ ] Drop the logarithm, since it makes the numbers strange. :: The logarithm is fine. The prior is not.
hint: What does a difference of 30 in logarithms mean in money?
explain: A prior is easier to judge by the data it expects than by its spread. If its imagined world is impossible, so is the prior.

--- v3
"We put the same penalty on every raw coefficient: income in dollars, age in years, and a dummy for city. City shrank to nothing, so city life does not matter." What is wrong?

- [ ] The penalty was too weak to show the effect. :: A weaker one would shrink less, but the comparison would still be unfair.
- [x] The penalty depends on units. A dummy needs a large coefficient to do the same work, so it was hit hardest. :: Measure income in cents and its coefficient escapes almost free.
- [ ] Dummies cannot be penalised. :: They can, once every column stands on the same scale.
- [ ] Nothing: the penalty was the same for all three. :: The same number is not the same belief when the units differ.
hint: What happens to a coefficient when you change dollars into cents?
explain: A common spread is a common belief only in common units. Standardise the columns, or give each coefficient a spread that makes sense for it.

=== skill | bayes.model-evidence | Evidence and model averaging
practice: Print the odds for several prior spreads, and average over the models that you cannot tell apart.
diagnostic: how the verdict moves when the spread of the prior is three times smaller or three times larger
risk: a very wide prior on the coefficient under test

--- v1
Two models of electricity demand come out with odds of 3 to 1. You need one forecast for next winter, with an interval. What do you do?

- [ ] Use the better model and forget the other. :: You would act as if a chance of one in four were nothing.
- [x] Mix the two forecasts, three parts to one, and take the interval of the mixture. :: The doubt between the models then shows in the width.
- [ ] Use the larger of the two, because it leaves out less. :: Size is not a reason. The evidence has already charged for it.
- [ ] Take the narrower interval, since it is more informative. :: Narrow is not right. It leaves out the doubt about the model.
hint: What are the two probabilities if the odds are 3 to 1?
explain: Odds of 3 to 1 are weights of 0.75 and 0.25. Averaging the forecasts keeps both, and the interval says honestly how far apart they are.

--- v2
A coefficient has a t statistic of 2.1. These are the odds for an effect under four priors.

| Spread of the prior, in standard errors | 1 | 3 | 10 | 30 |
|---|---|---|---|---|
| Odds for an effect | 2.1 | 2.3 | 0.9 | 0.3 |

What do you report?

- [ ] 2.3 to 1 for an effect, the strongest result. :: Choosing the prior by its result is a search, and the reader must know of it.
- [ ] No effect, since the widest prior is the most neutral one. :: The widest prior bets on enormous effects. That is not neutral.
- [ ] An effect, because t is above 1.96. :: At its best this t is worth less than 3 to 1.
- [x] All four, and the sentence that these data do not decide the question. :: The verdict turns inside a range of priors that sensible people hold.
hint: Does the verdict survive when the spread changes?
explain: When the answer depends on the spread, the spread is the news. Show the range and say that the data are not strong enough to end the argument.

--- v3
"The data favour no effect by 40 to 1. To keep our own views out of it, we gave the coefficient a normal prior with a spread of 1,000." What is wrong?

- [ ] Odds of 40 to 1 are too weak for a conclusion. :: They would be strong, if they came from the data.
- [ ] A normal prior is wrong. It should be flat. :: A flat prior is this mistake taken to its end.
- [x] The wide prior wrote the result. It bets on effects near 1,000, and any normal estimate looks like none beside that. :: Ten times wider, and the odds are 400 to 1, with the same data.
- [ ] Nothing: a wide prior has no influence. :: On an estimate, hardly any. On the odds between two models, all of it.
hint: What would the odds be with a spread of 10,000?
explain: Odds compare two bets. A model that bets on huge effects loses against zero whenever the effect is of ordinary size.

=== skill | bayes.samplers | Samplers
practice: Test the sampler on a hill whose averages you know, count refused steps as entries, and report effective draws.
diagnostic: the share of accepted steps and the effective sample size, read together
risk: ten thousand entries in a diary that are worth thirty draws

--- v1
A posterior has 40 smooth coefficients, and many of them trade off against each other. Which sampler do you reach for?

- [ ] Metropolis, moving all 40 at once with steps tuned for one coefficient. :: In 40 dimensions such steps are refused nearly always.
- [ ] Gibbs, one coefficient at a time. :: On narrow ridges each draw moves by a hair.
- [x] A Hamiltonian sampler that sets its own path length. :: It follows the ridges with the slope and does not stop too early or too late.
- [ ] A grid with 20 points for each coefficient. :: That makes 20 to the power of 40 points.
hint: Which of them knows where the ridge runs?
explain: The slope is the one thing that tells a walker the direction of a ridge. With smooth coefficients it can be had automatically, so use it.

--- v2
A Metropolis run of 20,000 steps reports: accepted 98 %, effective sample size 90. What do you change?

- [ ] Nothing, 98 % is excellent. :: It means that the walker proposes places right beside his own.
- [x] Make the steps longer, until about a third are accepted. :: The walker then covers ground, and each step is worth more.
- [ ] Make the steps shorter, so that all are accepted. :: He would get nowhere even more slowly.
- [ ] Run 20,000 more steps with the same length. :: That buys 90 more draws. Longer steps can buy thousands.
hint: How far does a walker get whom nobody ever refuses?
explain: Acceptance is not the goal. Effective draws are, and they are most plentiful when a fair share of the steps is refused.

--- v3
"We kept every 50th draw, so that the draws are independent and our averages more precise." What is wrong?

- [ ] It should be every 10th draw. :: Any thinning throws information away.
- [ ] Nothing: independent draws are better than dependent ones. :: One for one, yes. But 49 of 50 were thrown away for it.
- [x] The average of all draws is at least as precise. Thinning saves storage, not error. :: The full average is the average of 50 thinned ones, and it cannot wobble more than they do.
- [ ] The first 50 draws should have been dropped instead. :: Dropping the way up is sensible, but it has nothing to do with this claim.
hint: Write the full average as an average of fifty thinned averages.
explain: Dependence makes each extra draw worth less, but not less than nothing. Keep them all if you can store them, and report how much they are worth.

=== skill | bayes.chain-diagnostics | Chain diagnostics
practice: Send four walkers from far apart, cut every diary in two, and ask for an R-hat below 1.01 and 400 effective draws.
diagnostic: the rank-based R-hat and the effective sample size of every number that is printed
risk: a chain that looks calm because it never went where the trouble is

--- v1
A model of 60 small firms has an $\hat R$ of 1.04 for the spread between firms and 1.00 for all else. Each firm has few data. What do you do first?

- [ ] Report the results, since 1.04 is below 1.1. :: Half a chain is then worth about 13 draws. That is no basis for a 95 % interval.
- [ ] Run the same model fifty times longer. :: A walker who is thrown out of the neck will be thrown out fifty times as often.
- [x] Write each firm's effect as the spread times a standard normal, and run again. :: With few data in each firm this turns the funnel into a round hill.
- [ ] Drop the smallest firms, which cause the trouble. :: They are part of the question, and the funnel stays without them.
hint: Which shape does a spread and the effects it governs make together?
explain: A stubborn spread is the mark of a funnel. Other coordinates cure it, and more steps do not.

--- v2
Four chains give a posterior average with an effective sample size of 2,300. For the upper end of the 95 % interval it is 45. You want to print the interval. What does this tell you?

- [ ] Everything is fine, because 2,300 is far above 400. :: That is the worth for the centre. The interval lives in the tails.
- [x] The upper end rests on about 45 looks into the tail, so its last digits are noise. :: Ends of intervals need their own count.
- [ ] The average is wrong as well. :: The centre is well explored. A poor tail does not spoil it.
- [ ] The interval should be narrowed to where the chains have been. :: That would hide the doubt in place of measuring it.
hint: Where do the walkers spend few of their days?
explain: Effective draws belong to a number, not to a chain. Check the count for every quantity that you print, and for the ends of an interval most of all.

--- v3
"To save time we started all four chains at the top of the hill. $\hat R$ was 1.00 after 500 steps, so they have converged." What is wrong?

- [ ] Four chains are too few. :: Four are the usual minimum. The trouble lies in where they began.
- [ ] 500 steps are never enough. :: On an easy hill they can be plenty.
- [x] Chains that start together agree from the first step, whether or not they have seen the hill. :: The comparison only works if they had to find each other.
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

- [ ] Give the ten best the bonus. :: It would go to those who drove least.
- [ ] Drop every driver with fewer than 100 deliveries. :: The cut is arbitrary, and a driver with 101 is still measured badly.
- [x] Pull each share towards the average driver, more strongly where there are few deliveries. :: Twenty deliveries then say little, and nobody is thrown out.
- [ ] Rank by the number of late deliveries, not by the share. :: Those who drive least win again.
hint: How many late parcels do you expect in twenty deliveries by luck alone?
explain: The share of twenty deliveries wobbles far more than drivers differ. The pull weighs each record by what it can tell.

--- v2
Sixty clinics have scores with a variance of 5. The average chance variance of a score is 3. One clinic lies 6 points above the average, with a standard error of 2. What is its pulled score?

- [ ] 6 points above, since its own score is the best evidence about it. :: The other 59 clinics are evidence too: they say how rare such a clinic is.
- [x] 2 points above. :: The clinics truly differ with a variance of 5 − 3 = 2, so this one keeps 2/(2 + 4), a third.
- [ ] 2.4 points above. :: That is the share of a clinic with an average chance error. This one is measured less well.
- [ ] 3.3 points above. :: That uses the variance of 5, which still contains chance.
hint: First take chance off the scatter. Then compare what is left with this clinic's own error.
explain: The spread of the crowd is what remains after chance is taken off. Each clinic then keeps its own share of the distance.

--- v3
Forty schools are pooled. The one school with a special mathematics programme is pulled from +9 to +3, and its head calls that unfair. When does she have a point?

- [ ] Never, because pulled figures have smaller errors. :: They have a smaller sum of errors. Hers may well be larger.
- [ ] Always, because the pull biases every figure. :: Every figure is biased, and the errors are smaller all the same.
- [x] When the programme set the school apart before anybody saw the scores. :: Then the other 39 are not its crowd, or the target of the pull must contain the programme.
- [ ] When the score is high again next year. :: Then the weight of her school grows by itself. That is no fault in this year's figure.
hint: What did you claim when you put the 40 schools into one crowd?
explain: Pooling says that, before the scores, any school could have been any other. A trait that was known in advance breaks that claim, and belongs in the target.

=== skill | bayes.ranking | Rankings
practice: Ask what the list is for, give each place its chance to lie beyond the line, and print an interval for every rank.
diagnostic: the reliability of the figures, and the share of pairs that can be put in order
risk: a list whose ends were chosen by luck, and a programme that takes the credit for the way back
after: bayes.partial-pooling

--- v1
An airline sends the 20 crews with the most complaints to a course. Next year their complaints fall by a third. What may the airline conclude?

- [ ] The course works. :: Crews chosen for a bad year have a better one without any course.
- [ ] The course does nothing. :: The fall may hold luck and effect together. These figures cannot part them.
- [x] Little, until it knows how far such crews come back by themselves. :: Their pulled figures say what was to be expected without a course.
- [ ] Complaints are too noisy to be used for anything. :: Noise is a reason to pull them, not to throw them away.
hint: Why were these 20 crews chosen, and not others?
explain: The bottom of a list is part quality and part bad luck. The luck does not come back next year. Compare with the pulled figure, or with crews just above the cut.

--- v2
School scores have a reliability of 0.6. A ministry names the worst 5 % by score. How many of the named schools are truly among the worst 5 %?

- [ ] About 95 %. :: No error rate of 5 % was asked for. The 5 % is the length of the list.
- [ ] About 60 %, the reliability. :: That is the share of the scatter which is true, not the share of the names which are right.
- [x] A little fewer than half. :: It is 47 %. The others are bad too, but not that bad.
- [ ] About 5 %, no better than chance. :: The scores do carry information: the named are far below average as a group.
hint: Many schools lie close to the cut, and few lie far below it.
explain: Lists about extremes are much less reliable than the figures behind them. At a reliability of 0.9 it would still be only 74 %.

--- v3
Two offices watch 90 banks. One names the ten with the lowest scores. The other names those whose chance to lie below the legal limit is above 95 %. Which list would you defend in court?

- [ ] The first, because its length was fixed in advance. :: It has ten names even if all 90 banks are sound.
- [ ] The first, because it uses no model. :: It uses one without saying so: that every score is free of luck.
- [x] The second, because each name comes with a stated risk of being wrong. :: It can also be empty, which is a finding.
- [ ] Either one, since both name the same banks. :: A small bank with one wild year is on the first list and not on the second.
hint: What does each list say if every bank is sound?
explain: A place in an order is no evidence of a fault. The chance to lie below the limit is, and it says how sure you are.

=== skill | bayes.moving-parameters | Parameters that move
practice: Let the parameter take steps, learn how large they are, and print the number of observations that the belief is worth.
diagnostic: the forecast record of slow and of fast forgetting, on recent years as well as on all
risk: old data that make a belief look sharp, or a step that is set to zero because its best estimate is zero
after: bayes.updating

--- v1
A bank has 20 years of data on defaults and reports a very narrow interval for today's rate. In a model where the rate moves, a new year has a settled weight of 0.25. What do you tell the bank?

- [ ] The interval is right, because 20 years are a lot of data. :: They are, if the rate has stood still for 20 years.
- [x] The belief about today is worth four years, so the error is more than twice as large. :: One over 0.25 is four, and the root of 20/4 is 2.2.
- [ ] Use the last four years and throw the others away. :: Older years still count, with weights that fade. A hard cut wastes them.
- [ ] The interval must be five times as wide. :: Five is the ratio of the observations. Errors go with the root.
hint: What is a belief worth that gives each new year a quarter?
explain: When the truth moves, a belief is worth 1/K observations. The standard error follows from that number and not from the length of the file.

--- v2
A forecasting model gives each new month a weight of 2 %, which was learned in calm years. Now a crisis begins, and for a year all forecasts miss on the same side. What do you do?

- [ ] Keep the weight, since it was estimated on a long sample. :: The sample was calm. It never had to learn quickly.
- [x] Let the steps become larger. :: Misses on one side, month after month, are the mark of a belief that forgets too slowly.
- [ ] Raise the variance of the noise, because the misses are large. :: That would lower the weight. Noise misses on both sides, and these do not.
- [ ] Delete everything before the crisis. :: That is forgetting with an axe. Larger steps do it with a dial.
hint: Would pure noise miss on the same side twelve times?
explain: The size of the misses speaks about noise, and their order speaks about steps. A run on one side says that the level has moved and the belief has not.

--- v3
A model with a hidden volatility beats GARCH by 40 points of the forecast record over 2,000 days. Thirty-five of these points come from three days. What do you do next?

- [ ] Take the winner, since 40 points are overwhelming. :: They are, about three days. The other 1,997 hardly spoke.
- [x] Give both models shocks with fat tails and compare again. :: Three days that decide everything point to the tails.
- [ ] Remove the three days and compare again. :: They happened, and they are the days that matter most for risk.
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

- [ ] The average of the draws. :: It would run short about half of the time, at nine times the price.
- [x] The number that 90 % of the draws do not exceed. :: Nine over nine plus one.
- [ ] The number that 95 % of the draws do not exceed, as is usual. :: That level belongs to intervals. Here the costs choose the level.
- [ ] Nine times the average. :: The ratio of the costs sets a probability, not a multiple of the need.
hint: Move the order up by one unit. When does that help, and when does it hurt?
explain: At the best order the chance of being short, times nine, equals the chance of being over, times one. That happens at the 90 % point.

--- v2
You fit a Poisson model to accidents in 300 plants. In the data 40 % of the plants have none. In new data sets drawn from the posterior the share lies between 8 % and 15 %. What follows?

- [ ] The sampler has not converged. :: Bad chains would show in their diaries. This is a clean draw from a model that does not fit.
- [ ] The average number of accidents is estimated wrongly. :: It can be right while the zeros are wrong. The model was fitted to the average.
- [x] The model cannot make that many zeros, and you should change it if zeros matter for the decision. :: The check says where it is wrong. The use says whether that counts.
- [ ] Nothing, if the model had the best marginal likelihood. :: That ranks the models on the table. All of them may be poor.
hint: Could this model have produced the data in your hand?
explain: Drawn data are what the model thinks the world looks like. A feature that they never show is a feature that the model cannot explain.

--- v3
From ten years of losses an insurer computes a reserve that should last in 99 of 100 years, using the best-fitting bell. The yearly losses really follow a bell. What happens?

- [ ] The reserve lasts in 99 of 100 years, since the shape is right. :: That would need the true average and the true spread. Ten years do not give them.
- [x] It fails more often than once in 100 years. :: With ten years it is about once in 37.
- [ ] It fails less often, since estimates from few years are cautious. :: They are as often too low as too high, and too low costs more.
- [ ] That depends only on the prior. :: The gap appears with no prior at all, because two numbers are used as if they were known.
hint: Which two numbers did the computation take for certain?
explain: Average over what the two numbers may be. The bell becomes a curve with fatter tails, and the reserve from that curve lasts as often as it says.
