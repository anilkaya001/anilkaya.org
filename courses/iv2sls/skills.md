=== skill | iv2sls.endogeneity | Endogeneity diagnosis
practice: Before estimating, write what sits in the error, who set the regressor, and which way each link pulls the slope.
diagnostic: a hidden common cause, an answer from outcome to regressor, or noise in the regressor
risk: reading the slope of a trail of crossings as somebody's behaviour
after: ols.robust-standard-errors

--- v1
A shop chain regresses weekly sales of ice cream on its price and finds that dearer weeks sell more. Managers raise prices before hot weekends. What do you do first?

- [ ] Drop the hot weeks, which are outliers in price and in sales. :: They are not mistakes. They show how the price is set.
- [ ] Collect more weeks, until the slope turns negative. :: More weeks bring the same rule, and a sharper wrong number.
- [ ] Take logarithms, to allow for a curve in demand. :: The shape of the curve is not the trouble. The way prices are set is.
- [x] Write down who sets the price, and what they know. :: The managers know the weather, and heat sells ice cream. The price moves with the error, so the slope is not a demand curve.
hint: What else is different in the weeks with a high price?
explain: The price answers demand. Temperature can be added as a control, and what managers know beyond it still has to be argued away.

--- v2
A survey asks people how many hours they sleep and measures their memory. OLS gives 0.8 points an hour. In a small group with a sleep tracker, asking and measuring differ by an hour or two at random. Where does that push the 0.8?

- [x] It is too close to zero. :: Noise in x dilutes the slope. It shrinks by the share of the variance of x that is noise.
- [ ] It is too large. :: The errors add variation to x that has nothing to do with memory, which dilutes the slope.
- [ ] Nowhere, once the sample is large enough. :: Random errors average out in the outcome. In a regressor they do not.
- [ ] It cannot be said without the sign of the error. :: The error has no sign on average, and the shrinking does not need one.
hint: Noise in x and noise in y do different things.
explain: OLS tends to the effect times Var(x*)/(Var(x*) + Var(noise)), so a random error of measurement hides part of the effect.

--- v3
"Our regression has an R² of 0.96 and 40,000 observations, so the coefficient can be read as the effect." What is wrong?

- [ ] An R² of 0.96 shows that the model is over-fitted. :: With 40,000 rows it hardly is, and that is another question.
- [ ] The sample is too large for ordinary standard errors to mean anything. :: A large sample harms no standard error. It hides no bias either.
- [x] Neither number says how x was set. :: The bias is Cov(x, ε)/Var(x). Fit and size do not enter it.
- [ ] Nothing, if the coefficient is significant. :: A biased estimate becomes significant very easily when the sample is large.
hint: Write down the formula of the bias. Which of the two numbers stands in it?
explain: Fit describes how close the points are to the line. An effect needs a reason why x has nothing to do with the error.

=== skill | iv2sls.instrument-relevance | Instrument relevance
practice: Show how far the instrument moves the regressor, with the controls in, and in units that a reader can picture.
diagnostic: the first-stage coefficient, its sign, and its size beside the usual variation of the regressor
risk: a push that is real and too small to divide by

--- v1
You plan to use a mailed reminder as an instrument for vaccination in a study of sick days. What do you look at first?

- [ ] Whether people who got a reminder take fewer sick days. :: That is the reduced form. It matters only if the reminder changed who was vaccinated.
- [ ] Whether vaccinated people take fewer sick days. :: That is the comparison you distrust, since careful people do both.
- [ ] Whether reminders are related to the unobserved health of people. :: You cannot look at that. You argue it from how the reminders were sent.
- [x] How many more people were vaccinated when a reminder came. :: This is the first stage. Everything else is divided by it.
hint: What does the letter have to change before it can teach you anything?
explain: An instrument works by moving the regressor. A reminder that nobody follows cannot say what vaccination does.

--- v2
A first stage reads: distance to school in kilometres, coefficient −0.02 years, standard error 0.004. Distances have a standard deviation of 5 km, years of school one of 3. What do you see?

- [x] A push that is certain and very small. :: It is five standard errors from zero. And yet five kilometres more take away only a tenth of a year.
- [ ] A strong instrument, so other roads hardly matter. :: The t of −5 says that the push is real. It says nothing about what else distance changes, and any leak is divided by this faint push.
- [ ] An invalid instrument, with the wrong sign. :: Living further away and learning less is the expected sign.
- [ ] A useless instrument, with a coefficient close to zero. :: It is usable with care. How careful depends on the leak you must fear.
hint: Read the size and the precision separately.
explain: A large sample makes a faint push visible. It does not make it stronger, and δ/π grows as π shrinks.

--- v3
"The instrument is significant in the first stage without controls, so it is relevant." The paper controls for region in the main equation. What is wrong?

- [ ] Nothing: controls can only sharpen a first stage that is significant already. :: They may also remove everything that the instrument shares with the regressor.
- [ ] The first stage should use the outcome as well. :: The outcome never belongs in the first stage.
- [ ] Significance needs a sample of at least 1,000. :: No such number exists.
- [x] The first stage was shown without region. :: What counts is the push that is left once region is held fixed. If the instrument differs only between regions, nothing is left.
hint: Which variation in the instrument does the main equation use?
explain: The second stage works inside regions. So the first stage must be shown inside regions too.

=== skill | iv2sls.exclusion-restriction | The exclusion restriction
practice: List every road from instrument to outcome, close each in a sentence, and print how large a leak the result can bear.
diagnostic: the reduced form where the push cannot work, and the leak δ that would erase the result
risk: taking a random draw or a strong first stage for a proof of innocence

--- v1
A lottery gives some applicants a flat in another district. You use it as an instrument for the school that their children attend, with exam results as the outcome. What do you do with the exclusion restriction?

- [ ] It holds, because a lottery assigned the flats and nobody chose. :: The draw makes winners like losers. It does not stop a flat from doing other things.
- [ ] Test it by regressing exam results on winning. :: That shows the sum of all roads, with no way to tell them apart.
- [x] List what else a new flat changes, and size each item. :: Noise, crime, rent and a room of one's own do not pass through the school.
- [ ] Add the family's income after the move as a control. :: Income after the draw is itself a result of it, and holding it fixed can open new roads.
hint: Does the lottery say who got a flat, or what a flat does?
explain: The lottery settles independence. Exclusion is a claim about the flat, and it needs a list and a size for every item on it.

--- v2
The effect of an instrument on the outcome is 0.12. Among people whose treatment it could not change, it is 0.11 with an error of 0.02. What does this tell you?

- [ ] The instrument is strong and can be used. :: Strength is about the treatment, which is not in these two numbers.
- [ ] The treatment is worth about 0.01, the difference between the two. :: That is at most what is left for the road through the treatment. It is within the noise, and still to be divided by the first stage.
- [ ] The second group is too small to say anything. :: 0.11 is more than five standard errors from zero.
- [x] Another road is open, perhaps for nearly all of it. :: Where the treatment could not move, the outcome moved almost as much.
hint: What should the second number be if the instrument works through the treatment alone?
explain: In a group the push cannot treat, an innocent instrument does nothing. An effect there is a leak you can see.

--- v3
"Our F is 240, which rules out concerns about the exclusion restriction." What is wrong?

- [ ] F should be computed with clustered errors. :: It should, and even then it would not speak about other roads.
- [ ] An F of 240 is suspicious and suggests a coding error. :: Lotteries and laws often give an F of this size.
- [x] F describes the road to x and no other. :: Exclusion is about the roads to y. The two are separate claims.
- [ ] Nothing: with an F that large any leak is negligible. :: The leak is divided by the size of the push, not by F.
hint: Which arrow does F measure?
explain: A large F shrinks the error around β + δ/π. It leaves δ where it was.

=== skill | iv2sls.first-stage | First-stage design
practice: Write both stages side by side: the same controls and the same sample, with the instrument missing from the second only.
diagnostic: two regressions whose lists of regressors differ in the instrument and in nothing else
risk: a control or a curve that stands in one stage and not in the other

--- v1
Your model has pay on the left, and schooling and its square on the right. The instrument is a grant. How do you treat the square?

- [ ] Square the fitted values of schooling from the first stage. :: The square of a fitted value is not the fitted value of a square, and the slope is spoiled.
- [ ] Leave it as it is. :: Schooling looks like the only endogenous variable. But a function of an endogenous variable is endogenous.
- [x] Give it an instrument of its own. :: The square is tangled with the error as well. It is a second endogenous regressor and needs a first stage.
- [ ] Leave it out and keep the model linear. :: 2SLS is linear in the coefficients. Curves are allowed.
hint: How many endogenous columns stand on the right?
explain: Every endogenous column needs a first stage. The grant times a pre-determined trait is often used as the second instrument.

--- v2
First stage: training on lottery, age, sex. Second stage: pay on fitted training, age, sex, city. What do you see?

- [ ] A fair design, with one more control in the second stage. :: Fitted training was made without city, so what was discarded still contains city.
- [x] City stands in one stage only. :: The discarded part of training goes into the error, and it moves with city. That can bias the slope.
- [ ] Too many controls for one instrument. :: The number of controls has nothing to do with the number of instruments.
- [ ] The lottery should stand in the second stage too. :: Then nothing would be left to tell training from the lottery.
hint: Compare the two lists of regressors.
explain: Put city into the first stage as well. A routine that takes both lists at once will do this for you.

--- v3
"Training is yes or no, so we fitted a logit in the first stage and put its predictions into the second." What is wrong?

- [ ] A logit needs a larger sample than OLS. :: Sample size is not the problem.
- [ ] The predictions lie between 0 and 1, while training is 0 or 1. :: Fitted values may lie anywhere. The trouble is in what the logit leaves behind.
- [x] A logit's residuals can be tangled with its predictions. :: That spoils the slope. OLS keeps the two at a right angle by construction. A logit does so only if its curve is true.
- [ ] Nothing: a logit fits a yes or no better than a line. :: A better fit is not what the second stage needs.
hint: What does OLS guarantee about its residuals that a logit does not?
explain: Use OLS in the first stage, or use the logit's prediction as an instrument. Both keep the estimate consistent even if the logit is wrong.

=== skill | iv2sls.two-stage-least-squares | Two-stage least squares
practice: Print the first stage, the reduced form and their ratio, with an error computed from the real regressor.
diagnostic: a ratio that two tables of means can confirm, and residuals of the form y − xβ̂
risk: an error taken from the second stage, which can be far too small or far too large

--- v1
A vaccine offer raises vaccination by 30 points and lowers hospital stays by 6 for each 100 people offered. What does 2SLS report for each 100 people vaccinated because of the offer?

- [ ] 6 fewer hospital stays. :: That is what the offer does. Seven in ten people did not change what they did.
- [ ] 1.8 fewer hospital stays. :: Multiplying dilutes the effect a second time.
- [x] 20 fewer hospital stays. :: 6 over 0.30.
- [ ] 24 fewer hospital stays. :: Adding the two numbers mixes their units.
hint: The offer's effect on the outcome is spread over everyone who was offered.
explain: The reduced form over the first stage: 6/0.30 = 20.

--- v2
By hand, the second stage gives −1.2 with an error of 0.3. The routine gives −1.2 with 0.6. Which one do you report, and why do they differ?

- [ ] 0.3, the smaller and more efficient of the two. :: Both errors describe the same estimate. One of them is wrong.
- [x] 0.6, because it uses the real regressor in the residual. :: By hand, part of the real noise was offset by the effect times the discarded part of x.
- [ ] Their average, to be safe. :: One right and one wrong error do not average to a right one.
- [ ] Neither: a factor of two shows that the instrument is weak. :: The factor depends on β and the tangle, not on strength.
hint: Which residual describes the noise in the model?
explain: The slope is the same, and only one error uses y − xβ̂. The one by hand may be off in either direction.

--- v3
"Our reduced form is 0.01 with an error of 0.02, but 2SLS gives a large effect of 0.50, so the policy works." What is wrong?

- [x] The reduced form shows no effect, and dividing cannot create one. :: 0.50 comes from 0.01 over 0.02, and its error is as large as itself or larger.
- [ ] The reduced form is irrelevant once 2SLS has been computed. :: It is the numerator of 2SLS.
- [ ] The two numbers should be equal, so there is a mistake. :: They differ by the size of the first stage.
- [ ] Nothing: 2SLS corrects the reduced form for people who did not comply. :: It rescales it, together with its noise.
hint: 2SLS is a ratio. What stands on top?
explain: If the instrument does nothing visible to the outcome, the ratio has nothing to report, however large it looks.

=== skill | iv2sls.weak-instrument-diagnostics | Weak-instrument diagnostics
practice: Report the effective first-stage F with the controls in, and read one over F as the share of the OLS bias that may remain.
diagnostic: the first-stage F of the excluded instruments, measured with the errors the data have
risk: a precise-looking 2SLS interval centred near the OLS estimate

--- v1
A first stage with 40 valid instruments has F = 1.8, and 2SLS sits close to OLS. What do you do first?

- [ ] Report 2SLS, since the two estimates support each other. :: With F at 1.8 more than half of the OLS bias may still be in 2SLS.
- [x] Keep the one or two with the strongest story, and print an Anderson–Rubin set. :: Chosen by how they push and not by their F. And the set does not need the first stage.
- [ ] Add more instruments until the standard error shrinks. :: The standard error shrinks around the wrong centre.
- [ ] Drop the controls to raise F. :: That changes the question, and it may break the exclusion the instruments rely on.
hint: One over 1.8 is 0.56.
explain: Many faint instruments pull 2SLS towards OLS. Strength is what helps, not number. Let an argument pick the strong ones, because F picks the lucky ones.

--- v2
The ordinary first-stage F is 24. The effective F, with errors clustered by school, is 6. Which one describes the strength of the instrument here?

- [ ] The ordinary one, because it is what the 10 rule was written for. :: That rule assumes errors of constant variance, which clusters break.
- [x] The effective one, because it uses the errors these data have. :: It rescales the first stage by its true noise.
- [ ] Their average, 15. :: The two answer different questions and do not average.
- [ ] Neither, because F says nothing about bias. :: One over the effective F still approximates the share of bias left.
hint: Pupils in one school share shocks.
explain: Clustered errors carry less information than their number suggests, and the ordinary F does not know it.

--- v3
"We tried seven instruments and kept the one with F above 10, so weak instruments are not a concern." What is wrong?

- [x] Choosing by F keeps the lucky first stage, and that luck biases. :: Selection on F makes the problem worse and hides it.
- [ ] Ten is too low; the rule should be 20. :: A higher bar chosen after looking has the same flaw.
- [ ] Seven instruments are too few. :: The number is not the trouble; choosing among them by their result is.
- [ ] Nothing: F above 10 is what the rule asks. :: The rule is for an instrument chosen before the data were seen.
hint: What did the six rejected instruments have in common?
explain: An F that was searched for is not the F of a design. Decide the instrument first and report what it gives.

=== skill | iv2sls.overidentification | Over-identification diagnostics
practice: Show the answer of every instrument alone, and read J as a statement about their agreement and nothing else.
diagnostic: the separate estimates with their errors, and whom each instrument moves
risk: hearing innocence in a test that only hears agreement

--- v1
J rejects with p = 0.01. You have three instruments for a job-training course. What do you do first?

- [ ] Drop the instrument whose estimate differs most, and test again. :: Then you keep those that agree, which may share the same leak.
- [ ] Report 2SLS and say that the instruments are invalid. :: Different effects for different people also make J reject.
- [ ] Switch to OLS and leave the instruments out. :: A large J says nothing in favour of OLS.
- [x] Print what each instrument says alone, and whom it moves. :: With its first stage beside it. This shows who disagrees, and whether different people explain it.
hint: J says that they disagree. Who, and about whom?
explain: Look before you choose. The separate estimates carry far more information than their one-number summary.

--- v2
J is 0.9 with one degree of freedom, p = 0.34. Alone, the first instrument gives 0.21 (0.05) with F = 40. The second gives 0.50 (0.38) with F = 1. What do you see?

- [x] A test that cannot vouch for the first instrument. :: The second has no answer of its own to set against it. J would be nearly as quiet if the first were guilty.
- [ ] Two valid instruments, as the test confirms. :: The test compared a statement with a shrug.
- [ ] A guilty second instrument, whose answer is far from the first. :: 0.50 with an error of 0.38 is less than one error away from 0.21.
- [ ] A weak first instrument. :: Its F is 40.
hint: How precise is each witness?
explain: The guilt of one instrument shows in J only if another has an answer of its own. The second hardly moves x, so it can contradict nobody.

--- v3
"We used rainfall and rainfall squared. J has p = 0.6, so rainfall satisfies the exclusion restriction." What is wrong?

- [ ] J needs more than two instruments before it can say anything. :: Two are enough for one regressor.
- [ ] Squares are not allowed as instruments. :: They are, if rainfall itself is innocent.
- [ ] A p-value of 0.6 is too low to be sure. :: No p-value would show innocence.
- [x] Both instruments would share the same leak. :: They are made of one rain. A road from rain to the outcome bends both answers alike, and J hears agreement.
hint: Could one of them be guilty and the other innocent?
explain: Two instruments made of one variable share its roads. J can only show that they agree.

=== skill | iv2sls.first-stage-strength | The concentration parameter
practice: Think of instruments as signal over noise, and compare that ratio with the number of instruments.
diagnostic: what the instruments explain of the regressor, over the variance they leave, for each instrument used
risk: spending many instruments on very little movement
after: iv2sls.weak-instrument-diagnostics

--- v1
Two designs explain the same share of x: one with 1 instrument, one with 30. Which do you prefer for 2SLS?

- [x] The one with a single instrument. :: The same movement divided by one instrument gives thirty times the strength for each.
- [ ] The one with thirty, because more moments are always better. :: More moments help only when each brings movement of its own.
- [ ] Either: only the total explained matters. :: Bias depends on the movement per instrument.
- [ ] Neither can be used without a test of over-identification. :: That test speaks about validity, not strength.
hint: The bias left is one over (1 + μ²/l).
explain: Strength is shared out among the instruments. Thirty hands on one lever do not push thirty times.

--- v2
The strength μ² is 90 with 9 instruments. About what share of the OLS bias may 2SLS keep?

- [ ] About 1 % :: That would need a strength of about 900.
- [x] About 9 % :: One over (1 + 90/9) is 1/11.
- [ ] About 50 % :: That would need a strength equal to the number of instruments.
- [ ] None, because the instruments are valid :: Validity removes the bias only in the limit of a strong first stage.
hint: Divide the strength by the number of instruments first.
explain: One over (1 + 10) is 0.09.

--- v3
"Our sample doubled when we added a second census, and so did the number of instruments. The first stage is now twice as reliable." What is wrong?

- [x] Strength and number both doubled, so the strength per instrument, and the bias, stayed. :: The ratio decides.
- [ ] A census is not a random sample. :: True or not, it does not bear on the claim.
- [ ] Doubling the sample halves the standard error. :: It divides it by about 1.4, and the claim is about bias.
- [ ] Nothing: more data and more instruments both help. :: Here they cancel.
hint: What happens to μ²/l when both double?
explain: The bias depends on μ²/l. Data help only when the instruments do not multiply with them.

=== skill | iv2sls.anderson-rubin | Anderson–Rubin inference
practice: Print the Anderson–Rubin set beside the 2SLS interval in every table, whatever the first stage.
diagnostic: the shape of the set: an interval, all but a gap, the whole line, or empty
risk: a finite interval where the data put no bound on the effect

--- v1
You have one instrument with an F of 3. What do you print as the 95 % statement about the effect?

- [ ] 2SLS plus and minus 1.96 standard errors :: It assumes a normal estimate, which an F of 3 does not give.
- [x] The Anderson–Rubin set, even if it has no end :: It covers the truth in 95 % of samples at any strength.
- [ ] The OLS interval, since the instrument is weak :: OLS has the bias you set out to remove.
- [ ] Nothing, because the design has failed :: A set without a bound is a finding about the design, and readers need it.
hint: Which statement does not use the first stage?
explain: The Anderson–Rubin set is honest at any strength. If it is wide, the design is uninformative, and that is the news.

--- v2
Three instruments give an empty Anderson–Rubin set. Where do you look?

- [ ] At the sample size, which must be too small :: A small sample gives a wide set, not an empty one.
- [x] At the instruments: no single effect leaves all three unrelated to the rest :: One may reach y by its own road, or they may move different people.
- [ ] At the grid of values, which must be too coarse :: With the closed form there is no grid, and the set is still empty.
- [ ] At the first stage, which must be weak :: Weakness makes the set longer, not empty.
hint: What is being tested together with the value of the effect?
explain: The test asks at once whether the value is right and whether the instruments are valid. Empty means that the two cannot both hold.

--- v3
"The Anderson–Rubin set is −∞ to ∞, so there is a bug in the code." What is wrong with that sentence?

- [x] An unbounded set is correct when the first stage fails its own 5 % test. :: The set is bounded exactly when the first stage passes it.
- [ ] The set must be computed with a finer grid. :: No grid makes it finite if the first stage fails.
- [ ] The code should report the 2SLS interval in that case. :: That would replace an honest answer with a false one.
- [ ] Nothing; confidence sets are always finite. :: For effects that may be unidentified, a valid set cannot always be finite.
hint: Look at the first-stage F.
explain: The set is finite exactly when the first stage is significant. An endless set says that the instruments carry no news.

=== skill | iv2sls.compliers | Compliers and the LATE
practice: Say in one sentence how large the group is that the instrument moved, who they are, and what they gained.
diagnostic: the share of people moved, and their traits beside those of always-takers and never-takers
risk: an effect of a few people told as the effect on everyone
after: iv2sls.two-stage-least-squares

--- v1
A lottery for childcare places raises mothers' employment by 6 points. Use of childcare rises from 40 % to 55 %. What do you write?

- [ ] Childcare raises mothers' employment by 6 points. :: Six points is what winning does, spread over many mothers whom it did not move.
- [ ] Childcare raises employment by 11 points for the 55 % of mothers who use it. :: Forty of the 55 would have used it anyway, and the lottery says nothing about them.
- [ ] Childcare raises employment by 40 points for mothers. :: The number is right. The group is missing.
- [x] Childcare raises employment by 40 points for the 15 % whom winning moved. :: 6 over 0.15, with the group in the same sentence.
hint: Divide by the share of people who changed what they do.
explain: The gap in the outcome over the gap in use is the average effect for those who made the gap.

--- v2
Winners who took the course are 45 % women. Losers who took it are 60 % women. Winning raised attendance from 20 % to 50 %. What share of the people moved by the lottery are women?

- [ ] 45 %, the share among winners who went. :: Two in five of those winners would have gone without winning.
- [ ] 52.5 %, the middle of the two. :: Averaging adds the always-takers a second time.
- [x] 35 %, after the always-takers are taken out. :: (0.50 · 45 − 0.20 · 60)/0.30 = 35.
- [ ] It cannot be known without naming the compliers. :: Nobody can be named, but averages follow by subtraction.
hint: Losers who went show what the always-takers look like.
explain: Take the women who went among winners, subtract those among losers, and divide by the 30 % who were moved.

--- v3
"Two valid instruments for the same course gave 0.70 and 0.25. One of them must break the exclusion restriction." What is wrong?

- [ ] The two numbers are close enough to be the same. :: They may be far apart in standard errors and both be right.
- [x] Two innocent instruments may move different people. :: Their gains may differ, and each instrument reports its own compliers.
- [ ] The average of the two is the true effect, and neither is right alone. :: It is the effect of nobody in particular.
- [ ] Nothing: valid instruments must agree. :: They must agree only if everyone gains the same.
hint: Whom does each instrument move?
explain: Disagreement can mean a guilty instrument or different people. Compare the two groups before you accuse either.

=== skill | iv2sls.marginal-effects | Marginal treatment effects
practice: Write the two attendance rates beside every estimate, and ask whether a policy reaches people outside that window.
diagnostic: the window of people the instrument moves, on the line from keen to reluctant
risk: carrying an average from one window to people who stand in another

--- v1
A grant raises college attendance from 30 % to 40 % and pays off well for those it moved. The government wants attendance at 70 %. What do you ask for first?

- [ ] A larger sample of the same grant. :: It would measure the same window more sharply.
- [ ] The average return among all graduates, who know what college does. :: They chose college themselves and stand below 40 % on the line.
- [x] Evidence from a stronger push than this grant. :: It would reach people between 40 % and 70 % on the line. The grant never moved them, and they are more reluctant.
- [ ] Nothing more: a fair lottery is the best evidence. :: It is, about the people it moved.
hint: Which people would the plan move, and did the grant move them?
explain: The study speaks about places 0.30 to 0.40 on the line. The plan is about 0.40 to 0.70.

--- v2
Three offers of different size raise attendance from 10 % to 20 %, 40 % and 60 %. Their estimates are 0.8, 0.6 and 0.4. What do you see?

- [ ] Larger offers distort behaviour, so the first number is the true one. :: Each number is true for its own window.
- [ ] Weak instruments, whose estimates wander. :: Moves of 10 to 50 points of attendance are not weak.
- [x] Gains fall as the offer reaches people who are more reluctant. :: Wider windows add people further down the line, and the average drops.
- [ ] The offers have effects of their own on pay. :: Possible, but a falling curve explains the pattern without any guilt.
hint: Who joins the window when the offer grows?
explain: The averages over 0.1 to 0.2, 0.1 to 0.4 and 0.1 to 0.6 fall, so the people added at the end gain less.

--- v3
"The effect is 0.25 for those moved by the lottery, so making the course compulsory will bring 0.25 for each person added." What is wrong?

- [ ] LATE is always larger than the effect on everyone, so 0.25 is too high. :: It can be larger or smaller. It depends on the window.
- [x] The people added by a rule are not the people the lottery moved. :: They stayed away even when invited, and their gains were never observed.
- [ ] A rule works with less force than a lottery. :: It works with more, and that is why it reaches other people.
- [ ] Nothing, if the lottery was fair. :: A fair draw protects the comparison and not the leap to other people.
hint: Draw the line of people and mark who is moved by each.
explain: The lottery speaks about its own window. The rule acts on the people behind it.

=== skill | iv2sls.examiner-designs | Examiner and judge designs
practice: Name the rota, measure strictness without the person's own case, and show the first stage for every kind of case.
diagnostic: the spread of leave-one-out rates, balance inside the rota, and first stages kind by kind
risk: a first stage made of the person's own decision looking back
after: iv2sls.compliers, iv2sls.first-stage-strength

--- v1
Doctors on a night rota differ in how often they admit patients. You want the effect of admission on health a month later. How do you build the instrument?

- [ ] Each doctor's admission rate over all patients seen in the year. :: The patient's own admission is in it, with the reasons for it.
- [ ] A dummy for every doctor, in plain 2SLS. :: Its fitted values are the doctors' rates with the patient's own case left in.
- [ ] The doctor's years of experience, which no patient can choose. :: Experience also changes how patients are treated, which is another road.
- [x] Each doctor's rate over the other patients of the rota. :: Luck works inside a rota, and leaving the patient out removes that patient's reasons.
hint: Whose decisions may the instrument contain?
explain: The rate of the others is luck for this patient. The patient's own case is not.

--- v2
In a judge design the first stage is 0.6 for all cases together. It is 0.9 for violence, 0.7 for theft and −0.2 for drugs. What do you see?

- [ ] A strong design, with a large first stage for two of three kinds. :: Strength is not the question that the third number raises.
- [ ] Noise in a rare kind of case. :: Perhaps, and the standard error would tell you. As it stands it is a warning.
- [x] Some people in the drug cases get negative weights. :: Strict judges hold fewer of them. The weaker demand on judges fails for that kind.
- [ ] Proof that judges were not assigned at random. :: Judges can differ by kind of case even under a perfect rota.
hint: What must be true, on average, for each kind of case?
explain: Each person's weight is the covariance of strictness with what the judges would do in that case. For drug cases it is negative on average.

--- v3
"We have 300 examiners, so the design is far from having too few instruments, and our F of 40 shows that examiners matter." The rates include each applicant's own file. What is wrong?

- [x] Three hundred identical examiners would also give a large F. :: The own file does that. F must be computed from the examiners' other files.
- [ ] The number of examiners is too small for a design of this kind. :: Many designs have fewer. The number is not the flaw.
- [ ] F should be above 100 for examiner designs. :: No such line exists, and a higher bar would not repair the flaw.
- [ ] Nothing: 300 examiners average out the noise. :: Each decision sits in its own instrument, however many examiners there are.
hint: What would F be if all examiners had the same true rate?
explain: The first stage contains the decision itself. Take it out, compute F again, and see what is left.

=== skill | iv2sls.shift-share | Shift-share designs
practice: Say whether the shares or the shocks are innocent, count the shocks that matter, and compute errors over shocks.
diagnostic: one over the sum of squared industry weights, and the industries that carry the estimate
risk: seven hundred rows taken for seven hundred experiments
after: iv2sls.two-stage-least-squares

--- v1
You build an instrument for migration into 300 cities. It multiplies each origin country's old share in a city by the later national inflow from there. A referee asks where its randomness comes from. What do you answer first?

- [ ] From the national inflows, which are decided elsewhere and which no city can choose. :: They may answer growth in the very cities where migrants already live. That is a claim to defend, not a fact.
- [ ] From the 300 cities, which is a large sample. :: A sample size is not a source of randomness.
- [ ] From adding city characteristics as controls. :: Controls help one of the claims. They do not replace it.
- [x] From one of two claims that I must defend: innocent shares or innocent inflows. :: The formula has two ingredients, and one has to carry the argument.
hint: Which of the two ingredients was handed out by something like luck?
explain: Pick the ingredient, state the claim, and show the checks that belong to that ingredient.

--- v2
A shift-share study has 500 regions and 60 industries. One over the sum of squared weights is 6. The robust t is 4.1. What do you look at?

- [ ] The 500 regions, which are enough to make the t reliable. :: Regions with the same industries share their shocks and their other fortunes.
- [ ] The 60 industries, which are plenty for an argument from luck. :: Most of them carry almost no weight.
- [x] The 6, which counts the draws of luck. :: The design holds six industries' worth of shocks. The robust t does not know it, and a test over industries does.
- [ ] The controls, to see why t is so large. :: A large t can be honest. This one was computed from the wrong count.
hint: How many draws of luck does the instrument contain?
explain: The effective number of shocks is the sample size of the argument from luck. Errors must be built from it.

--- v3
"Industries' shares in each region sum to between 0.05 and 0.40, because we use factories only. We left the sum out, since it has no meaning of its own." What is wrong?

- [ ] Shares must always sum to one, so the instrument cannot be used. :: It can, with one more control.
- [x] The instrument is larger wherever there are more factories. :: Whatever was hit. Without the control, factory regions are compared with the rest.
- [ ] Shares below 0.05 should be dropped. :: That changes the regions, and the trouble stays.
- [ ] Nothing: the shocks are what identifies the effect. :: Their average level multiplies the sum of the shares, and that is not luck.
hint: Add the same number to every shock. Does the instrument change more in some regions than in others?
explain: With shares that do not sum to one, the average shock no longer cancels. Put the sum among the controls.
