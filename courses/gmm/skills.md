=== skill | gmm.moment-conditions | Moment conditions
practice: Write the belief as a sentence that is zero on average in the population, and defend it before you open the data.
diagnostic: whether the sentence speaks of an error nobody sees, and why it should hold there
risk: a condition that is true in every sample by construction and says nothing about the world
after: ols.robust-standard-errors, iv2sls.overidentification

--- v1
People forecast the inflation of each month once last month's figure is out. You believe that they use everything they know. You have their errors, month by month, and inflation itself. Which moment condition says so?

- [ ] The square of the error is zero on average. :: That asks for forecasts without error, which nobody claimed.
- [ ] The error of this month is unrelated to this month's inflation. :: The surprise is part of this month's inflation, so the two go together even for a perfect mind.
- [ ] Inflation is zero on average. :: That is a statement about prices and not about forecasters.
- [x] The error of this month is unrelated to last month's inflation. :: That number was known, so nobody who used it can be wrong in step with it.
hint: What did they know when the forecast was made?
explain: Every piece of news that was known in time gives one moment condition. What arrived later gives none.

--- v2
A saver plans ahead. Her pricing error is multiplied by three pieces of news: a constant, last quarter's interest rate, and this quarter's growth of consumption. J rejects. Where do you look first?

- [ ] At the constant, which is the same in every quarter :: A constant is always known in advance, so it is a fair piece of news.
- [ ] At last quarter's interest rate, which moves with many things :: She knew it when she decided. If it fails, the model fails.
- [x] At this quarter's growth of consumption :: She could not know it when she decided. It contains the surprise that the pricing error is made of.
- [ ] At the number of quarters, which must be too small :: A small sample makes J unreliable, but it does not repair a wrong sentence.
hint: Put yourself on the day of her decision. Which news has arrived?
explain: The condition holds for news that was known. A variable from the future is related to the error even if the model is right.

--- v3
"The residuals of our regression average exactly zero, so the assumption of a mean-zero error is confirmed." What is wrong?

- [ ] They average zero only if the errors are normal. :: They do so for any errors whatever.
- [x] The constant was chosen to make them average zero. :: It does so whatever the truth is. One condition was spent on one unknown, and nothing is left to confirm it.
- [ ] The J statistic should have been used to confirm it. :: With as many conditions as unknowns J is zero as well.
- [ ] Nothing: the sample agrees with the assumption. :: It had no way of disagreeing.
hint: How was the constant found?
explain: A sample condition that holds by construction is no evidence. The first evidence comes from a condition that was not used up.

=== skill | gmm.gmm-identification | GMM identification
practice: Ask of every unknown which moment moves when it moves, and look at the rank of the slopes.
diagnostic: the slopes D, and how far the moments move for a short step in each direction of the parameters
risk: a count of equations, although two of them ask for the same combination

--- v1
Patients arrive at a clinic at the rate λ and are treated at the rate μ. The average queue depends on λ/μ alone, and that is all you have measured. You need λ and μ. What do you add?

- [x] The number of arrivals in an hour :: It moves with λ alone, and then the ratio gives μ.
- [ ] The average queue on another day :: It again depends on the ratio alone.
- [ ] Many more hours of the same measurement :: The ratio becomes sharper. The two rates stay as unknown as before.
- [ ] A better optimiser, with many starting values :: The floor of the valley is a line. No search can find a point on it.
hint: Double both rates. Which measurement notices?
explain: A new moment helps if it moves where the old ones stand still. More of the same makes the river narrower, not shorter.

--- v2
Two moments, two unknowns. When θ₁ moves by one, the moments move by 1.00 and 2.00. When θ₂ moves by one, they move by 0.31 and 0.61. What do you notice?

- [ ] The slopes of θ₂ are small, so θ₂ is near zero. :: The size of a slope depends on units, and it says nothing about the value.
- [ ] There are two moments for two unknowns, so all is well. :: The count is right, and the rank is almost one.
- [ ] The second moment has larger slopes and should be used alone. :: One moment cannot find two unknowns.
- [x] Moving θ₂ by one is nearly the same as moving θ₁ by 0.3. :: Raise θ₂ by 1 and lower θ₁ by 0.3, and next to nothing happens. One direction is hardly felt.
hint: Divide the first pair by the second, number by number.
explain: Identification fails when one unknown can be traded for the other without the moments noticing. Compare the columns of D, not their number.

--- v3
"We match twelve moments with three parameters, so the model is well identified." What is wrong?

- [ ] Three parameters should be matched with three moments. :: More moments are welcome when they carry news.
- [ ] Twelve is too small a number for three parameters. :: There is no such rule.
- [x] All twelve may react in one and the same way. :: Then they count as one, and two directions stay free.
- [ ] Nothing: twelve is more than three. :: Counting is necessary, and it is not enough.
hint: Is it the number of moments that matters, or what they react to?
explain: Move each parameter a little and print how the twelve moments change. Three clearly different patterns are what you need.

=== skill | gmm.gmm-criterion | The GMM criterion
practice: Bring the moments into comparable units, search from several starts, and print how many votes each moment has.
diagnostic: the votes of the single moments, and whether the answer changes with the units
risk: an answer that was chosen by the units of measurement

--- v1
A model is fitted to two moments, the mean wage of about 3,000 and the share in work of about 0.7. Both get the weight one. What do you do?

- [ ] Leave it, since both are treated alike :: A miss of 1 % is 30 for the wage and 0.007 for the share. Only one of them is heard.
- [ ] Measure the wage in cents, for accuracy :: Then the wage speaks a hundred times louder still.
- [ ] Drop the share, because it hardly matters :: It hardly matters because of its unit, not because of what it says.
- [x] Divide each by its standard error :: Then a miss counts for as much as it is surprising. Weights from the inverse of the noise do the same.
hint: How large is a miss of one per cent in each of the two?
explain: Weights of one are a choice too, and the units make it. State the weights and why.

--- v2
Three instruments alone answer 0.4, 0.5 and 2.9. Together, with weights that give no negative vote, they answer 2.7. What do you look at?

- [ ] The average of the three, 1.3, which is safer :: It is another set of votes, and nobody has argued for it either.
- [ ] The first two, which must be weak :: They may be, but the numbers only show that they are hardly heard.
- [x] The votes: the third must hold nine out of ten :: Only then can the joint answer lie so close to 2.9.
- [ ] The sample size, which must be too small :: A small sample can spread the answers. It does not explain who decides.
hint: The joint answer is an average with weights. Which weights give 2.7?
explain: A joint estimate is a vote among the single ones. If one instrument decides, the paper is about that instrument.

--- v3
"The criterion is 0.0003 at the lowest point, so the model fits almost perfectly." What is wrong?

- [x] That number has no scale of its own. :: It changes with the units and the weights. Only n times the criterion, with weights from the noise, can be held against chance.
- [ ] It ought to be exactly zero if the model is good. :: It is zero with as many moments as unknowns, for good models and bad ones.
- [ ] A value of 0.0003 is large for a criterion. :: Nobody can say that either, without units.
- [ ] Nothing: it is close to zero. :: Measure one moment in thousands, and it is close to anything you like.
hint: What happens to it if one moment is measured in cents?
explain: Print the misses themselves, each in its own unit, and J if the weights allow it. The bare criterion tells a reader nothing.

=== skill | gmm.iv-as-gmm | IV as GMM
practice: Write the belief behind an IV estimate as a moment condition, and say what the weights of 2SLS take for granted.
diagnostic: the answer of each instrument alone, its votes, and how large the errors are where it is alive
risk: a valid instrument that makes two-stage least squares less precise, unnoticed

--- v1
One instrument answers with an error of 0.10. A second valid one, on other people, has an equally strong first stage but answers with an error of 0.40. How do you use it?

- [ ] Add it to two-stage least squares, because valid instruments help :: With half of the votes each the error becomes about 0.21.
- [x] With weights from the noise, or not at all :: The best votes are 16 to 1, and the error falls slightly below 0.10.
- [ ] Drop it, because such a noisy instrument cannot be valid :: Noise is not a leak. It says little, and what it says is honest.
- [ ] Average the two answers by hand :: That gives half of the votes to each, as two-stage least squares does here.
hint: What is the error of half of one answer plus half of the other?
explain: Two-stage least squares votes by the strength of the first stage. It does not ask how noisy the outcome is that comes back.

--- v2
Instrument A alone says 0.14, and B alone says 0.31. Two-stage least squares says 0.15, and A holds 94 % of the votes. Which sentence belongs in the paper?

- [x] "The estimate rests on A; B alone says 0.31." :: The reader sees who decided. Print both answers with their own errors.
- [ ] "Two independent instruments agree on an effect of about 0.15." :: One of them says so. The other says twice as much and is not heard.
- [ ] "The effect lies between 0.14 and 0.31." :: Two single answers are not the ends of an interval.
- [ ] "B is invalid, since it disagrees with A." :: Luck or different people can make them differ too.
hint: Whose number is 0.15?
explain: The joint estimate hides the vote. Show the single answers with their errors beside it.

--- v3
"Our instrument is uncorrelated with the outcome, which supports the exclusion restriction." What is wrong?

- [ ] It must be uncorrelated with the regressor instead. :: Then it would be useless, because it moves nothing.
- [ ] The correlation should be tested with J. :: J compares several instruments. It does not speak about this one.
- [ ] Nothing: an instrument must have nothing to do with the outcome. :: It must have nothing to do with the *error*.
- [x] A good instrument should move the outcome, through the regressor. :: No relation may mean no effect, no first stage, or a leak that hides the effect.
hint: On which road is it allowed to reach the outcome?
explain: The condition is about the error, and the error is never seen. No correlation with the outcome can stand for it.

=== skill | gmm.efficient-weighting | Efficient GMM weighting
practice: Learn the weights only when the noises differ a lot and the sample can teach them, and show simple weights beside.
diagnostic: the gap between the answer with simple weights and the one with learned weights
risk: weights that heard the same noise as the moments they weigh

--- v1
You match 45 variances and covariances of incomes, from 800 households with a long right tail. Which weights come first?

- [ ] The inverse of the estimated noise, because it is efficient :: It is so for endless samples. Here 800 households must teach a matrix of 1,035 numbers.
- [ ] The inverse of the estimated noise, repeated until it settles :: Repeating does not remove the lean. It can make it worse.
- [x] Simple weights, with the learned ones beside them :: Weights that were fixed in advance cannot lean. Simulations for such models usually favour equal ones.
- [ ] None: match the 9 variances only, without weights :: That leaves out most of what you know, and the choice of weights is still there.
hint: How many numbers does the weight matrix contain?
explain: With long tails a moment that came out small also looks calm, and the learned weights trust it. Altonji and Segal found this lean in 1996.

--- v2
Equal weights give 0.52 with an error of 0.06. Learned weights give 0.41 with an error of 0.02. What do you look at?

- [x] The gap of 0.11, which is large against either error :: Something in the weights has moved the answer. Long tails are the first suspect.
- [ ] The error of 0.02, which shows that the learned weights have worked :: It takes the weights for known, and that is the question.
- [ ] J, which will tell which column is right :: J is built from the same learned weights, and it does not rank estimates.
- [ ] The average of the two, 0.465 :: It mixes a leaning number with an honest one.
hint: Would two estimates of the same thing differ by so much?
explain: If both were centred on the truth, the gap would be a matter of the noise in the first. It is nearly twice that. Say so, and lean on the simple column.

--- v3
"The inverse of Ω gives the most weight to the moments that tell us most about θ." What is wrong?

- [ ] It gives the most weight to the noisiest moments of all. :: The other way round: noisy moments get little.
- [ ] It affects the standard errors and not the estimate. :: The estimate moves with every change of the weights.
- [ ] Nothing: that is what efficient means. :: It is half of it.
- [x] It knows the noise of a moment, not its slope. :: How much a moment moves with θ stands in D. Votes need both.
hint: Can a moment be very precise and have nothing to do with θ?
explain: A moment that never moves with θ may have a tiny variance and a huge weight. By itself it says nothing about θ. (It can still help, if its noise goes with that of a moment that does.)

=== skill | gmm.j-test | The J test
practice: Write down the leak that J could not hear, then read J as agreement among the beliefs and nothing more.
diagnostic: the leftovers at the lowest point, each in its own unit and in its own standard errors
risk: a quiet J that is read as proof, or a loud one that is read as bias

--- v1
Three instruments, one regressor, $J = 9.8$ with $p = 0.007$. What do you do first?

- [x] Print the answer of each instrument alone, together with its error :: Now you see who disagrees with whom, and by how much.
- [ ] Remove the instrument with the largest leftover and test again :: The next J has been chosen by the last one, and its p-value is spoiled.
- [ ] Go back to least squares :: A quarrel among instruments says nothing in favour of least squares.
- [ ] Use equal weights, so that J becomes smaller :: The quarrel stays. Only the ruler has changed.
hint: J is one number. What are the three behind it?
explain: Two answers together and one apart tell another story than three answers spread out. Then decide between a leak and people who differ.

--- v2
A panel of 90 firms, 85 moments, one unknown. $J = 71$ with $p = 0.84$. What do you look at?

- [ ] The moments, which are now supported by the data :: They have not been examined. The test had no chance to object.
- [ ] The value of p, which shows a nearly exact model :: So large a value is typical of a test that has gone blind.
- [ ] The standard error, which must be small with 85 moments :: It will look small, and it is not to be believed.
- [x] The count of moments, against the 90 firms :: J cannot pass 90, and it would need 106 to reject. The test cannot say no.
hint: How large can J become at the most?
explain: J is n times an R², so it stops at n. Keep the number of moments far below the number of units.

--- v3
"All four instruments come from one reform of the tax law, and J accepts them. The exclusion restriction has been tested." What is wrong?

- [ ] Four instruments are too few for a test. :: Two are enough to disagree.
- [x] Four children of one reform would share any leak of it. :: If the reform reached the outcome by another road, all four would err alike, and J cannot hear that.
- [ ] J only works if the errors have equal size. :: With weights from the pulls themselves it does not need that.
- [ ] Nothing: J accepted four independent witnesses. :: They are one witness who speaks four times.
hint: Which wrong would make all four answers wrong by the same amount?
explain: J hears disagreement. Instruments with the same origin agree whether they are right or wrong.

=== skill | gmm.gmm-variance | Robust GMM variance
practice: Use the sandwich for the weights you really used, with a noise matrix that knows how the observations are related.
diagnostic: the slopes, the noise of the pulls, and whether the formula belongs to the weights
risk: the error of the best weights printed beside an estimate that used others

--- v1
You estimate with weights that were fixed in advance, from 300 villages with 40 people each. Which variance do you compute?

- [ ] $(D'\Omega^{-1}D)^{-1}/n$, since Ω is robust :: That formula belongs to weights from the noise, and yours were fixed.
- [x] The sandwich, with Ω from the village sums :: Add the pulls inside each village first. That is right for any weights, and it allows neighbours to be alike.
- [ ] The sandwich, with Ω from the 12,000 single pulls :: Neighbours share weather, prices and teachers. Their pulls are related.
- [ ] The inverse of the curvature of the criterion :: It has the right shape only when the weights are the inverse of the noise.
hint: Two questions: which weights, and which observations are related?
explain: The outer parts of the sandwich carry your weights, and the middle carries the noise. Each has to match what you did and what the data are.

--- v2
A single moment has the noise 0.5 a person and the slope −0.02. There are 400 people. What is the standard error of θ?

- [ ] 0.0005 :: That multiplies by the slope. A flat moment makes θ less certain, not more.
- [ ] 0.025 :: That is the error of the mean pull. It still has to be divided by the slope.
- [x] 1.25 :: The mean pull has the error 0.5/20 = 0.025, and 0.025/0.02 = 1.25.
- [ ] 25 :: That forgets the 400 people.
hint: Noise over slope, and then the root of n.
explain: A moment that hardly moves with θ says little about it, however well it is measured.

--- v3
"Our weights were equal, which is not efficient, so we took the standard errors from the sandwich." What is wrong?

- [ ] Equal weights ignore Ω, so Ω has no place in the errors. :: The weights ignore the noise. The estimate still contains it, and its error has to say how much.
- [ ] The sandwich is only valid for weights from the noise. :: The short formula needs those weights. The sandwich does not.
- [ ] An estimate that is not efficient is biased. :: Any fixed positive definite weights lead to the truth in large samples. Efficiency is about the spread.
- [x] Nothing: the sandwich holds for any fixed weights. :: It prices the estimate that was really computed.
hint: Which of the two formulas takes the best weights for granted?
explain: Say which weights you used, print the sandwich that belongs to them, and say which observations Ω allows to be related.

=== skill | gmm.weak-identification | Weak identification
practice: Draw the criterion along each parameter and measure how high its walls stand above the noise.
diagnostic: the height of the criterion far from its lowest point, on both sides
risk: a standard error taken from the floor of a valley that has no walls
after: gmm.gmm-identification, iv2sls.weak-instrument-diagnostics

--- v1
Two-step GMM says 2.4 with a standard error of 1.3. Along the parameter, the criterion rises to 12 on the left and never passes 3 on the right. What do you report?

- [ ] 2.4, with the interval from −0.1 to 4.9 :: The curvature at the lowest point knows nothing of the plain on the right.
- [ ] Nothing, because the parameter is not identified :: One side is identified well. That is a finding.
- [ ] 2.4, with a larger standard error of about 3 :: A symmetric interval cannot describe a valley with one wall.
- [x] A 95 % set that is open above :: The data rule out small values and say little about large ones. Say how far you searched.
hint: Compare the two sides of the valley.
explain: A standard error describes the floor. When one side is a plain, report the set and say where the search ended.

--- v2
Four starting values lead the optimiser to γ = 3, 3, 41 and 60, the edge of its range. The criterion there is 0.4, 0.4, 0.9 and 1.0. What do you look at?

- [ ] The optimiser, which should be replaced by a better one :: It has done its work. The criterion is almost flat between the four points.
- [x] The curve of the criterion from 0 to 60 :: Draw it against the 95 % line. Four points within 0.6 of each other lie on one plain.
- [ ] The number of observations, which must be too small to compute the criterion :: The criterion is computed without trouble. It has little to say.
- [ ] The point with the lowest value, which is the answer :: It is the lowest by 0.5, and chance moves the criterion by more than that.
hint: How large is the difference between 0.4 and 1.0, in units of the noise?
explain: Different end points with nearly the same height are the signature of weak identification, not of a bad optimiser.

--- v3
"We added thirty instruments, and the standard error fell from 0.9 to 0.2. So identification is no longer a concern." What is wrong?

- [x] Many faint instruments pull the estimate towards least squares. :: Its error shrinks on the way there. The strength per instrument decides, not their number.
- [ ] Thirty instruments need at least a hundred observations each, so three thousand. :: No count of observations repairs instruments that carry nothing.
- [ ] The standard error should have been clustered. :: It may be so, but clustering does not bring the centre back.
- [ ] Nothing: more moments can only add information. :: That holds for known weights and strong moments, and here neither is given.
hint: What do thirty instruments explain by chance alone?
explain: Compare with an estimate from few instruments, or with continuous updating. If the answer moved towards least squares, you have seen the bias at work.

=== skill | gmm.s-sets | S sets
practice: Compute the criterion with the variance taken at each tested value, and keep every value below the χ² line.
diagnostic: the shape of the set and the height of its floor against the line
risk: a short set that is read as precision when its floor almost touches the line

--- v1
You have four moments and one unknown, and weak instruments. How do you build a 95 % set that does not need them to be strong?

- [ ] Take the two-step estimate, plus and minus 1.96 standard errors :: It needs a valley with walls on both sides.
- [ ] Keep every value within 3.84 of the lowest two-step criterion :: That distance is χ² with one degree only when identification is strong.
- [x] Keep every value with S at most 9.49, its variance computed there :: At the true value S is χ² with four degrees, whatever the instruments do.
- [ ] Bootstrap the two-step estimate and take the middle 95 % :: The bootstrap repeats the bias of the estimate it starts from.
hint: At the true value the moments are pure noise. How many of them are there?
explain: Four moments, four degrees of freedom, 9.49. The set may be long, open or empty, and all three are answers.

--- v2
An S set from four moments runs from 0.8 to 2.3. Its floor is 8.1, and the water line stands at 9.49. What do you look at next?

- [ ] The standard error of the two-step estimate, for comparison :: It would add nothing about why the set is short.
- [ ] A finer grid, because the set may hold more values :: The curve is smooth, and the shore is where it is.
- [ ] A larger range, because the set may continue elsewhere :: Worth checking once, but it does not explain a floor of 8.1.
- [x] Which moment pulls against the others :: The floor is close to the line. The set is short mostly because little water is left.
hint: How much room is there between the floor and the line?
explain: Drop one moment at a time and watch the floor. With three moments left the line is 7.81. The moment whose removal lets the floor fall furthest is the one that disagrees.

--- v3
"The S set is empty, so our estimate is infinitely precise." What is wrong with that sentence?

- [x] No value satisfies all the moments together. :: So the model or a moment is wrong. An empty set is a rejection.
- [ ] The set must be computed again with more observations. :: More observations would only make the rejection clearer.
- [ ] The grid was too coarse to hit the narrow set. :: The floor of a smooth curve lies above the line, and no grid changes that.
- [ ] Nothing: the shorter the set, the better the estimate. :: Length alone does not measure precision when moments can disagree.
hint: What does it mean that even the best value lies above the line?
explain: S asks two questions at once: is this the value, and do the moments hold? Empty means that no value lets them hold.

=== skill | gmm.pricing-kernel | The pricing kernel
practice: Ask in which states an asset pays, and price it by how dear money is there.
diagnostic: the covariance of the return with the kernel, and the errors E[qR] − 1 in points a year
risk: a premium expected for every risk, or a test that forgives a noisy kernel
after: gmm.gmm-criterion, gmm.j-test

--- v1
Two funds have the same average return and the same standard deviation. Fund A does best in recessions, fund B in booms. Which one should a saver without other assets like it hold?

- [x] Fund A, because it pays when a dollar is worth most :: The same average, delivered at a better time.
- [ ] Fund B, because its gains come when markets are strong :: They come when a dollar is worth least.
- [ ] Either, because mean and standard deviation are equal :: Those two figures leave out when the money arrives.
- [ ] Neither, because a saver should hold the riskless asset :: Fund A lowers the risk of her whole life, which a bill cannot do.
hint: What is an extra dollar worth in a recession?
explain: The kernel weighs payoffs by the state in which they come. With equal averages, the better timing wins.

--- v2
A kernel leaves these errors: small shares +3.1 points a year, large shares −0.2, bills −8.4. J does not reject. Which figure do you look at first?

- [ ] The p-value of J, because it sums up all errors :: It measures them in the kernel's own noise, and this noise may be large.
- [ ] The +3.1 of small shares, which is the known anomaly :: It matters, but it is not the largest error here.
- [x] The −8.4 of bills, because the mean of the kernel is wrong :: A kernel that misprices a sure dollar by 8 % is wrong in its simplest property.
- [ ] The −0.2 of large shares, because they are most of the market :: This error is close to nothing.
hint: Which asset needs only the mean of the kernel?
explain: Read the errors asset by asset, in points a year. The riskless asset tests the mean of the kernel and nothing else.

--- v3
"This share is extremely volatile, so theory says that it must earn a high premium." What is wrong?

- [ ] Volatile shares must earn a low premium. :: Volatility alone sets no premium in either direction.
- [x] Only risk that moves with the kernel earns a premium. :: Swings that have nothing to do with anybody's spending can be spread away.
- [ ] The premium depends on the past return, not on the risk. :: The past return is an estimate of the premium, not its cause.
- [ ] Nothing: higher risk means higher return. :: That slogan leaves out which risk is meant.
hint: What stands in the formula for the premium: a variance or a covariance?
explain: The premium is minus the covariance with the kernel, over its mean. Bad timing is rewarded, wildness is not.

=== skill | gmm.volatility-bounds | Volatility bounds
practice: Compute how much a kernel must move at each mean, and place the model's kernel in that picture before testing it.
diagnostic: the mean and the spread of the model's kernel against the cup of the returns
risk: a model with enough spread whose mean implies an absurd interest rate

--- v1
A strategy earns 8 % a year above bills, with a standard deviation of 16 %. Your model's kernel has a mean of 0.97 and a spread of 0.20. What follows?

- [ ] The model may still be right, since its mean is close to one :: The mean is fine. The spread is the trouble.
- [x] The model cannot price this strategy, whatever the correlation :: It needs a spread of at least 0.5 × 0.97 = 0.49.
- [ ] The strategy must be a fraud :: It may be, but the bound compares it with one model only.
- [ ] The model needs a lower mean :: At this spread it would have to fall to 0.40, and then a riskless dollar would earn 150 % a year.
hint: Divide the mean of the excess return by its standard deviation.
explain: The ratio is 0.5, so the kernel must move by at least half its mean. It moves by 21 %.

--- v2
A kernel has mean 0.88 and spread 0.55. The lowest point of the cup is 0.37, at a mean of 0.99. Where do you look?

- [ ] At 0.55 against 0.37, so the kernel passes :: The bound depends on the mean, and at 0.88 it is far higher.
- [ ] At the number of assets, which should be larger :: More assets make the cup narrower, not wider.
- [x] At the height of the cup at 0.88 :: It is far higher there. And one over 0.88 is 1.14, a riskless rate of 14 % that bills never paid.
- [ ] At the sample size, since the bound holds only for many years :: The bound is estimated, but this kernel misses by far more than its error.
hint: What does a riskless dollar cost under this kernel?
explain: Two numbers are asked of a kernel, its mean and its spread. Being right about one does not excuse the other.

--- v3
Consumption grows by 1.5 % a year, give or take 1 %. "A risk aversion of 40 fits the premium on shares, so the puzzle is solved." What is wrong?

- [ ] By definition, nobody's risk aversion can be larger than about ten. :: It can be any number. Whether it is believable is another question.
- [x] It leaves out the interest rate such a person implies. :: The same number sets both. With patience 0.99 the riskless rate would have to be about 70 % a year.
- [ ] The premium depends on patience, not on risk aversion. :: Patience cancels in the relative spread of the kernel, and that spread sets the premium.
- [ ] Nothing: the parameter was estimated from the data. :: It was chosen to fit one moment and never shown the second.
hint: Such a person expects to be richer every year. What would she want from a bank?
explain: She would borrow from her richer future, unless the rate were very high. Fear moves the premium and the riskless rate together. Look at the whole cup, not at its height alone.

=== skill | gmm.simulated-moments | Simulated moments
practice: Freeze the random numbers, play the model, and choose the parameters at which its moments equal those of the data.
diagnostic: the criterion drawn around its lowest point, and the recovery of known parameters from played data
risk: a search that chases fresh random numbers, or follows slopes that a count does not have
after: gmm.gmm-variance, foundations.monte-carlo

--- v1
Your model of job search can be simulated but not solved. A colleague offers a fast formula that is right to about 5 %. What do you do?

- [ ] Use the formula, because simulation adds noise :: An error of 5 % never averages out. Simulation noise does.
- [x] Match simulated moments, with ten samples for every real one :: The price is a standard error 5 % larger, around the right centre.
- [ ] Simulate one million samples first, to make the moments exact :: Ten are enough. The data are the larger noise by then.
- [ ] Give up the model and choose one with a formula :: That lets the mathematics choose the economics.
hint: What does the factor 1 + 1/H say for ten samples?
explain: Noise that is centred on the truth is cheap. An approximation that is wrong in one direction is not.

--- v2
The search returns exactly its starting values after three steps, and the criterion there is large. What do you look at?

- [ ] The moments, which must fit already :: A large criterion says that they do not.
- [ ] The number of artificial samples, which is too large :: More samples make the steps finer, not coarser.
- [ ] The random seed, which should be changed :: A new seed gives new steps of the same kind.
- [x] Whether one of the moments is a count :: A count stays still for a tiny step. Then every numerical slope is zero, and the search believes it has arrived.
hint: How does the search find out which way is down?
explain: Shares and counts are step functions of the parameters. Use a method that compares heights, or take wide steps.

--- v3
"We used the same random numbers for every value of the parameters, so our simulated samples are not independent of each other." What is wrong?

- [x] Nothing: two values can only be compared under the same luck. :: Whatever differs between the two samples then comes from the parameters.
- [ ] Each value of the parameters needs numbers of its own. :: Then the criterion shakes between two visits to the same point, and no search can settle.
- [ ] Samples that depend on each other bias the estimate. :: Their noise is centred. It costs the factor 1 + 1/H in the variance, and no more.
- [ ] The standard error must be larger, because luck was used twice. :: Every value sees the same luck, so it is counted once.
hint: Suppose the search comes back to a point. What would fresh numbers do to the height it finds there?
explain: Keep one set of numbers for the whole search. To see how much the seed matters, run the whole search again with another set.

=== skill | gmm.moment-sensitivity | Sensitivity to moments
practice: Print how far each estimate moves when each moment moves by one per cent.
diagnostic: the matrix (D'WD)⁻¹D'W, in units a reader can use
risk: a headline number that rests on one doubtful moment nobody was told about

--- v1
Your estimate of risk aversion uses three moments. A reader distrusts the second. What do you show her?

- [x] How far the estimate moves with the second moment :: She multiplies it by the error she suspects, and has her answer.
- [ ] The J statistic, which tests all three together :: It says nothing about how the estimate leans on the second.
- [ ] The standard error, which already contains all doubt :: It contains sampling noise, and no doubt about a wrong moment.
- [ ] A new estimate without the second moment, and nothing else :: Useful, but it answers whether to drop it, not how much an error of a given size matters.
hint: She wants to do the sum herself.
explain: With the matrix in the paper, every reader can price her own doubt.

--- v2
Sensitivities to a 1 % rise in each moment: wages +0.1 %, hours +0.0 %, quits +2.4 %. The quit rate comes from a survey that misses short jobs. What do you look at?

- [ ] Hours, because the estimate ignores them altogether :: That is worth knowing, but it does no harm.
- [x] Quits, on which the estimate leans most :: Missing 10 % of them moves it by about a quarter: 2.4 times 10 % is 24 %.
- [ ] Wages, which are measured best and matter to everybody :: They hardly move the estimate.
- [ ] The average of the three, 0.8 % :: Errors come in one moment at a time and do not average.
hint: Multiply the sensitivity by the error you suspect.
explain: A small sensitivity forgives bad data. A large one turns a survey's footnote into your headline.

--- v3
"Our model has six parameters and matches all six moments exactly, which confirms it." What is wrong?

- [ ] Six moments are too few for any model. :: The number is not the trouble. That none was left over is.
- [ ] The moments should have been weighted. :: With as many moments as parameters the weight has no effect.
- [x] Six free parameters can match almost any six numbers. :: The fit was built in, so it is no evidence.
- [ ] Nothing: an exact match is the best result possible. :: It is the only result possible here, right or wrong.
hint: Could the model have failed to match them?
explain: Ask for moments that were not used. A model that gets those right has said something.
