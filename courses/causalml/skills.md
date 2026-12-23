=== skill | causalml.regularisation-bias | Regularisation bias
practice: Keep the effect you want out of the reach of a machine that was tuned to forecast.
diagnostic: columns that stand close to the treatment and were dropped because the forecast did not miss them
risk: defending an effect with the quality of a forecast
after: did.counterfactual-trend, mle.model-comparison

--- v1
A team has a lasso that forecasts sales almost perfectly from price, weather and 200 other columns. They need the effect of price. What do you advise?

- [ ] Read the coefficient of price from the lasso, since the forecast is so good. :: The penalty has pulled it towards zero, and columns close to price may be gone.
- [ ] Refit by least squares on the columns the lasso kept, and read it there. :: This undoes the pull. It does not bring back what was dropped for being close to price.
- [ ] Tune the penalty more finely until the coefficient settles. :: A finer answer to the question about sales is still not an answer about price.
- [x] Ask which of the other columns forecast price, and hold those fixed as well. :: What stands close to price is what its effect needs and the forecast does not miss.
hint: What did the machine never get asked?
explain: A forecast of sales does not care whether price or its companions get the credit. Ask a second question, about price.

--- v2
In the outcome lasso a control has a zero. In a regression of the treatment on the controls, the same control has t = 11. What do you do with it?

- [x] Hold it fixed. :: Close to the treatment and faint in the forecast is exactly the kind of column whose loss costs an effect most.
- [ ] Leave it out, because the lasso found that it does not matter. :: It found that the forecast can do without it.
- [ ] Leave it out: so close to the treatment, it inflates the standard error. :: A longer interval in the right place is better than a short one beside it.
- [ ] Use it as an instrument. :: Being close to the treatment is not enough for that. It must also have no other road to the outcome.
hint: The effect misses by β times the correlation with the treatment.
explain: The closer a column stands to the treatment, the less the forecast misses it and the more the effect needs it.

--- v3
"Both models forecast wages with the same error, so it makes no difference from which one we read the effect of the union." What is wrong?

- [ ] The one with fewer columns is always better. :: Neither the number of columns nor the error decides about an effect.
- [x] Equal forecasts can hand out the credit differently. :: One may give it to the union, the other to its companions. The error on new people does not see which.
- [ ] The errors must be compared on new people. :: That would be a better comparison of forecasts, and still none of effects.
- [ ] Nothing, if both models contain the union. :: Both contain it, and they may still hold different things fixed.
hint: What does an effect depend on that a forecast error never shows?
explain: Many models forecast alike. They agree about wages and disagree about the union.

=== skill | causalml.double-selection | Double selection
practice: Look for controls twice, once for the outcome and once for the treatment, and hold fixed whatever either look keeps.
diagnostic: the columns that only the second look found, and whether each came before the treatment
risk: many faint reasons that both looks pass over

--- v1
You have 900 people and 40 facts about each from before a scholarship. How do you choose the controls?

- [ ] A lasso for grades, then a regression on what it keeps. :: One look loses what is close to the scholarship and faint for grades.
- [ ] Two looks, so that a machine decides and not a person. :: They would be sound, but nothing forces a choice here, and every choice is a bet.
- [ ] Take those whose t statistic is above 2 in the regression for grades. :: That is one look with another price.
- [x] Hold all 40 fixed and let nobody choose. :: With many more people than columns the plain regression bets on nothing and loses little precision.
hint: Count the people and the columns.
explain: Selecting is for the case in which everything does not fit. With 40 facts and 900 people everything fits.

--- v2
The look at the outcome keeps 5 columns and the look at the treatment 12, two of them the same. Which columns enter the last regression?

- [ ] The two that both looks kept. :: A column that matters may be faint in one of the two. Asking for both loses it.
- [ ] The five for the outcome, since the outcome is what you want to explain. :: You want an effect. The other ten are there because they stand close to the treatment.
- [ ] The twelve for the treatment. :: That would throw away columns that take noise out of the outcome, and some that matter.
- [x] All fifteen that at least one look kept. :: One loud answer is enough to stay.
hint: A column may be lost only if both looks pass over it.
explain: The union has 5 + 12 − 2 = 15 columns. The method protects you because one loud answer is enough.

--- v3
"Double selection kept the certificate of the course as a control, and the effect of the course went to zero. So the course has no effect." What is wrong?

- [x] The certificate never belonged on the menu, because the course hands it out. :: The second look keeps whatever is close to the course, and nothing is closer.
- [ ] The penalty was too small, so too many columns were kept. :: At any reasonable penalty the certificate would be kept first.
- [ ] A lasso cannot handle a column of zeros and ones. :: It can. The trouble is what this column means.
- [ ] Nothing: the method is valid with any number of controls. :: It is valid for controls from before the treatment.
hint: When did each column come into being?
explain: The machine sees closeness and not order in time. Holding a consequence fixed removes the effect you were looking for.

=== skill | causalml.orthogonal-scores | Orthogonal scores
practice: Forecast the outcome and the treatment from the background, and regress what is left of one on what is left of the other.
diagnostic: how well both forecasts do on new people, for several machines
risk: a treatment that is forecast almost perfectly, so that nothing is left to compare
after: causalml.double-selection

--- v1
A machine forecasts sales from price and 60 facts about each shop. You need the effect of price. What do you add?

- [ ] More trees, until the forecast of sales is as good as it gets. :: A better forecast of sales still charges each remaining mistake to price.
- [x] A second forecast, of price, and then leftover on leftover. :: Now a mistake about sales hurts only where the forecast of price is wrong too.
- [ ] The importance that the machine gives to price. :: Importance says how much a forecast uses price. It is not an effect.
- [ ] A forecast of sales for each price, and the average difference. :: That is one machine with a switch, and it finds too little.
hint: What must be wrong as well before a mistake about sales can do harm?
explain: With two forecasts the mistakes multiply. With one they are passed on in full.

--- v2
A forest for the outcome explains 45 per cent on new people, the one for the treatment 2 per cent. Yet the treatment was not handed out at random. What worries you?

- [ ] Nothing: a treatment that is hard to forecast is as good as random. :: It may be hard for this machine only. You know that it was not random.
- [ ] The outcome forecast, because 45 per cent is too little. :: No forecast has to be nearly perfect. The other one knows next to nothing.
- [x] The forecast of the treatment may be too weak. :: Then it protects nothing. With no knowledge of who was treated you are back at one forecast.
- [ ] The leftovers of the treatment are too large for a small standard error. :: Large leftovers make the error smaller. The trouble is where the centre lies.
hint: What does the second forecast do if it knows nothing?
explain: Try other machines for the treatment, a straight line among them, and see whether 2 per cent is all there is.

--- v3
"The method is orthogonal, so it does not matter which machine we use." What is wrong?

- [x] It forgives small mistakes only. :: The miss is a product of two mistakes. A weak machine makes large ones, and large times large is not small.
- [ ] It holds only for forests. :: Any machine may be used, if it forecasts well enough.
- [ ] It holds only if both forecasts come from the same machine. :: They may come from different ones, and often should.
- [ ] Nothing: that is what orthogonal means. :: It means flat at the truth, and not flat everywhere.
hint: Is a floor that is flat in one place flat everywhere?
explain: Twelve machines on one question once gave answers from −3.9 to +2.1. Compare how well they forecast new cases.

=== skill | causalml.cross-fitting | Cross-fitting
practice: Learn every forecast from other people, fold by fold, and pool what is left.
diagnostic: how far the answer moves when the folds are cut again
risk: people who belong together in different folds
after: causalml.orthogonal-scores

--- v1
In an experiment a deep network forecasts the outcome of the very people it was trained on. After taking the forecast away, the effect is 0.2, and the plain difference is 1.1. What happened?

- [ ] The network took out the noise, and 0.2 is the clean effect. :: A coin was tossed, so the plain difference is centred. Precision cannot move it that far.
- [ ] The experiment was not random after all. :: Nothing here points to that. The gap appeared with the forecast.
- [ ] The network was trained too briefly. :: Longer training would make it remember even more.
- [x] The network remembered the outcomes, with the effect inside them. :: So the effect left together with the forecast. A person's own weight in the forecast is lost to the effect.
hint: What does the outcome of a treated person contain?
explain: Learn the forecast from other people, and the effect comes back.

--- v2
You have 9,000 school reports of 3,000 children, three each. How do you cut the folds?

- [ ] At random by report, since that gives the most even folds. :: Then most children are judged by a machine that has read their other reports.
- [ ] By year, so that the past teaches the future. :: Good for a forecast of next year. Here the same child would still be met again.
- [x] By child, so that the three reports stay together. :: Then nobody is judged by a machine that has met them.
- [ ] No folds, because 9,000 is large enough. :: A machine that remembers does so in samples of every size.
hint: What does a machine know about a child after two reports?
explain: Whatever belongs together goes into one fold: a child, a firm, a village.

--- v3
Ten random cuts into folds give effects from −0.4 to +1.9, each with a standard error of 0.5. What do you report?

- [ ] The cut with the smallest standard error. :: That is choosing the answer by its looks.
- [x] The median, the range and a warning. :: The error must count the spread between the cuts. So much movement says that the machines are unstable in this sample.
- [ ] The average of those that are significant. :: This keeps the large ones and throws the rest away.
- [ ] The first cut, since it was the one you had planned. :: It is honest, but it hides that the next cut says something else.
hint: Does an answer that depends on the dice deserve one number?
explain: Report the median and the range. Then look for the reason: few people, wild machines, or groups without a counterpart.

=== skill | causalml.overlap | Overlap
practice: Draw the chance of treatment for both groups in one picture, and report only for the people who have a counterpart.
diagnostic: how many people stand where the other group is missing, and how many equal voices the weights are worth
risk: an average over everybody that rests on a handful of unusual people
after: causalml.cross-fitting

--- v1
A clinic gives a new therapy to nearly all severe cases and to few mild ones. You must report its effect. What do you do first?

- [x] Draw the chance of treatment for both groups. Count the untreated among the severe. :: If there are none, no method can tell how the severe fare without the therapy.
- [ ] Fit a richer outcome model that can fill in the missing severe cases. :: It would fill them in from mild cases. Nothing in the data can check that.
- [ ] Weigh each patient by one over the chance, which repairs the imbalance. :: Weights make rare patients louder. They cannot make absent ones speak.
- [ ] Add severity as a control and report the coefficient. :: The line would then guess for the severe from what it saw among the mild.
hint: Who could show what a severe patient looks like without the therapy?
explain: Overlap comes before estimation. It can be seen, and what it shows decides whose effect you can report.

--- v2
In a weighted comparison 900 untreated people are worth 14 equal voices. Where do you look?

- [ ] At the outcome model, which must be wrong. :: No outcome enters the count of voices. It is made of weights alone.
- [x] At the people with the largest weights. :: Who are they, and why were they not treated? A few people with a tiny chance of staying untreated carry the whole average.
- [ ] At the sample size, since 900 is too few. :: Nine hundred equal voices would be plenty. These are not equal.
- [ ] Nowhere: weights always lower the number. :: They do a little. From 900 to 14 is a warning.
hint: Voices are the squared sum of the weights over the sum of squares.
explain: A handful of people with extreme chances decides the answer. Look at them one by one.

--- v3
"We trimmed chances below 0.1 and above 0.9. The effect fell from 2.0 to 1.2, so the earlier estimate was biased." What is wrong?

- [ ] The cut should have been 0.05. :: Another cut gives another group. It does not repair the sentence.
- [ ] Trimming raises the standard error, so the two cannot be compared. :: It often lowers it, and this is not the trouble here.
- [ ] Nothing: a trimmed estimate is always the better one. :: It is often steadier, and it answers for fewer people.
- [x] The two numbers speak about different people. :: Another group can have another effect without any bias. People with extreme chances may gain more than the rest.
hint: Are the people who were left out like the others?
explain: Leaving people out changes the question. Compare who they are before you call the first answer wrong.

=== skill | causalml.doubly-robust | Doubly robust estimation
practice: Average one score a person, built from a guess of the outcome and a guess of the chance, both made on other people.
diagnostic: whether the regression, the weighted and the doubly robust answer agree
risk: trusting two models that are wrong in the same place

--- v1
You trust your model for who gets a subsidy, because the rule is written down. You have little idea what shapes the outcome. Which estimate do you report?

- [ ] The regression of the outcome on subsidy and controls. :: It rests entirely on the model you do not trust.
- [ ] Weights from the written rule alone. :: Centred, but often far less precise than needed.
- [x] The doubly robust score: chances from the rule, a rough model for the outcome. :: The right chances keep it centred, and even a rough outcome model takes out noise.
- [ ] None, because one of the two models is probably wrong. :: One good model is all the score asks for.
hint: What can a rough outcome model spoil when the chances are right?
explain: The score is centred if either guess is right. A rough outcome model cannot hurt the centre here, and it usually helps the precision.

--- v2
Regression says +0.8, weights say −0.3, and the doubly robust score says −0.2. The largest weight is 6. What do these numbers suggest?

- [x] The outcome model is probably wrong. :: The correction is large: it moved the score from the regression almost to the weights. It averages what the regression missed.
- [ ] The weights are unstable, so the regression is the safest. :: A largest weight of 6 is small. The weights are not the trouble.
- [ ] The three should be averaged. :: Averaging a wrong answer with two right ones keeps part of the mistake.
- [ ] Nothing, because estimates always differ a little. :: A change of sign is not a little.
hint: The doubly robust score is the regression plus a correction. How large is the correction?
explain: When the chances are right, the score lands near the weighted answer. Look for what the outcome model leaves out.

--- v3
"Our estimate is doubly robust, so it is robust to variables we could not measure." What is wrong?

- [ ] It should be triply robust for that. :: No number of models replaces a variable that is not in the file.
- [x] It forgives a wrong formula, not a missing reason. :: Both models look at what was measured, and both need the assumption that no reason is hidden.
- [ ] It holds in large samples only, and nobody knows what is large. :: With a hidden reason it fails in samples of every size.
- [ ] Nothing: that is what the name says. :: The name speaks of two models, not of hidden variables.
hint: Which assumption stands at the head of the statement, before either model?
explain: The score forgives one wrong model of the recorded past. It has no answer to a reason nobody wrote down.

=== skill | causalml.honest-groups | Honest groups
practice: Let one half of the people draw the groups, and fill them with numbers from the other half.
diagnostic: the gain of the best group among people who had no part in finding it
risk: a table of subgroups that is a search done by hand
after: causalml.doubly-robust

--- v1
A trial finds no average effect. Among 30 subgroups one gains 0.9 with a standard error of 0.4. What do you make of it?

- [ ] The treatment works for this group, t = 2.25. :: The best of 30 useless groups stands about two standard errors above zero by luck.
- [x] It is about what luck gives the best of 30. :: Its t of 2.25 is no better than the record that chance would set.
- [ ] The group is too small to say anything. :: Its size is already in the standard error. The trouble is the other 29.
- [ ] Test it again on the same people with a robust error. :: The same luck would be measured a second time.
hint: How lucky is the best of thirty?
explain: The best of 30 is a record. Ask new people before you believe it.

--- v2
A tree drew six groups on half of a sample. Which numbers go into the paper?

- [ ] Those of the first half, because the groups fit it best. :: That is why they flatter. The groups were drawn around the luck of this half.
- [ ] Those of the whole sample, because it is largest. :: Half of it drew the groups, and its luck comes along.
- [x] Those of the second half. :: For people who had no part in drawing them, the groups are fixed in advance.
- [ ] Those of the first half, with wider intervals. :: The centre is wrong as well. Width does not move it back.
hint: Who had no part in drawing the groups?
explain: One half draws the map, and the other half walks it.

--- v3
"Our subgroups were not chosen by a machine, so we need no honest half." The appendix shows 24 subgroups, and the text discusses the largest gain. What is wrong?

- [ ] Nothing: honesty is only for trees. :: It is for every search, with a machine or by eye.
- [ ] They should have used a tree, because it finds better groups. :: It would search even harder.
- [ ] Every subgroup needs at least 1,000 people. :: Size does not remove the luck of the best among many.
- [x] Whoever picks the largest of 24 has searched, by hand. :: The best of 24 stands almost two standard errors too high.
hint: How did this one subgroup get into the text?
explain: A choice made after looking is a search. Say how many you looked at, or check the winner on new people.

=== skill | causalml.testing-heterogeneity | Testing who gains
practice: Regress the outcome on the lot and on the lot times a guess made by strangers, and read the slope.
diagnostic: the slope on the guess among people who taught nothing, and its median over many cuts
risk: "significant for women and not for men" taken for a difference
after: causalml.honest-groups

--- v1
A paper says: "The programme helps girls (t = 2.3) but not boys (t = 1.4)." Which number is missing?

- [x] The difference between the two, with its standard error. :: Its t could be as small as 0.6.
- [ ] The average effect for all children, with its own t value beside it. :: It would be useful, but it does not compare the two.
- [ ] The number of girls and of boys who took part in the programme. :: The two t values reflect it already.
- [ ] A forest that finds more groups. :: The question about these two is still open.
hint: Which comparison does the sentence make without showing it?
explain: Two effects can be nearly equal while one passes 1.96 and the other does not.

--- v2
On people who taught the machine nothing, the slope on its guess is −0.3 with a standard error of 0.1. What does that show?

- [ ] The machine is wrong, so there is nothing to learn. :: It is wrong about the direction. It still sorts people.
- [ ] The treatment harms people on average. :: The average is the other coefficient.
- [x] People do not all gain the same. :: Any slope that is not zero shows it, whatever its sign. The guess merely has the order upside down.
- [ ] The sample was cut badly. :: A bad cut makes a slope noisy. It does not make it three standard errors.
hint: What must the slope be if everybody gains the same?
explain: With equal gains the slope is zero for every guess. This one is not.

--- v3
A pilot has just enough people to see the average effect. The team also wants to know whether the effect differs between two halves by half of the average. How many people does that take?

- [ ] Twice as many. :: That would do for the average within one half.
- [ ] Four times as many. :: That is for a difference as large as the average itself.
- [x] Sixteen times as many. :: The difference has twice the error and half the size, so four squared.
- [ ] The same number, if a forest is used. :: No machine creates information that is not there.
hint: Compare the t of the difference with the t of the average.
explain: Twice the error and half the size make a quarter of the t. To gain a factor of four, a sample must grow sixteenfold.

=== skill | causalml.policy-value | The value of a rule
practice: Average the scores, less the cost, over the people whom a rule picks, and quote the number from people who did not choose the rule.
diagnostic: the value on fresh people beside the value on those who chose the rule
risk: a rule for actions that nobody was ever given
after: causalml.testing-heterogeneity

--- v1
A clinic has 200 places in a programme and a good forecast of who will fall ill. It gives the places to those with the highest risk. What is missing?

- [ ] Nothing: whoever stands at the highest risk also gains the most from help. :: They may be beyond help. High risk and large gain are two different forecasts.
- [x] A forecast of what the programme changes for each person. :: Places should go where they change most, or the clinic should say that need decides.
- [ ] A better forecast of the risk. :: It would sort need more finely and still say nothing about the gain.
- [ ] A larger programme. :: The question is who gets the places there are.
hint: What does the forecast of illness say about the programme?
explain: Need is one forecast, gain is another. Decide which of the two you want, and measure that one.

--- v2
A team tests 500 targeting rules on one experiment. The best is worth 1.8 a person on that experiment and 0.7 on a second one. What do you report?

- [x] 0.7, from the second experiment. :: These people had no part in the choice.
- [ ] The average of the two, 1.25. :: The first number contains the luck of the best of 500. Averaging keeps half of it.
- [ ] 1.8, since the first experiment was planned for this. :: It chose the rule, so it cannot judge it.
- [ ] Neither, because the two do not agree. :: They need not agree. The first is flattered, and by about this much.
hint: Which people did not take part in choosing?
explain: The value of a winner is read off people who did not elect it.

--- v3
A lender has always refused everybody with a score below 500. Can its files show what would happen if the limit were lowered to 450?

- [ ] Yes, by weighting the accepted people just above 500. :: Weights make existing files louder. They do not create the missing ones.
- [ ] Yes, with a doubly robust score. :: It too needs a chance above zero for each action.
- [ ] No, unless it holds very many files. :: A million files with a score above 500 say nothing about 470.
- [x] No, whatever the method. :: Nobody between 450 and 500 ever got a loan. What was never tried cannot be judged, by any weighting.
hint: How many people with a score of 470 were ever given a loan?
explain: The lender would have to accept a few of them at random. Until then any answer is a guess from other people.

=== skill | causalml.adaptive-data | Data from a system that learns
practice: Ask how the data were chosen, weight each outcome by the chance it had at that moment, and distrust plain averages.
diagnostic: whether an arm was used more often after it had done well
risk: a dropped arm whose bad luck stands in the files for ever
after: causalml.policy-value

--- v1
A site let a system choose among five headlines for a month. The least shown headline has a click rate of 1.1 per cent, the most shown 2.0. What do you conclude?

- [ ] The least shown headline is about half as good. :: Its rate is too low, because it was dropped while it had bad luck.
- [ ] Nothing at all can be learned from such files. :: With the stored chances the averages can be made fair again.
- [x] The gap is overstated, and the files need weights or a fresh test. :: A dropped headline never got the chance to recover.
- [ ] The most shown headline's rate is too low by the same amount. :: The bias is largest where few people were shown a headline.
hint: When does a system stop showing a headline?
explain: Good luck is asked again, bad luck is not. The averages of the losers suffer most.

--- v2
You want to know how much better a new drug is than the old one, with an interval you can trust. Which design do you choose?

- [ ] Send more and more patients to the drug that is ahead. :: It helps the patients in the trial, and it blurs the comparison.
- [ ] Stop as soon as one drug is ahead by two standard errors. :: Whoever looks often enough will see that by luck.
- [x] Equal shares and a size that is fixed in advance. :: Both averages are fair, and the usual interval holds.
- [ ] Try each drug once and continue with the better one. :: One patient decides, and the loser is never asked again.
hint: Is the goal to measure, or to earn while learning?
explain: A bandit is made for earning. For measuring, keep the shares fixed.

--- v3
In the files of an adaptive system the total of an arm is fair, but its average is not. Why?

- [x] It divides by a number that depends on the luck. :: That number is how often the arm was used. Good luck is spread over many uses, bad luck over few.
- [ ] The system stores the totals more carefully. :: Both are computed from the same records.
- [ ] The arms differ. With equal arms both would be fair. :: The average is biased even if all arms are the same.
- [ ] A total has a smaller standard error. :: Precision has nothing to do with it. This is about the centre.
hint: What do you divide by, and what does that number depend on?
explain: Each use adds the true mean to the expected total. Dividing by a number that moves with the luck breaks the balance.
