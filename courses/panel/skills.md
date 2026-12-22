=== skill | panel.panel-structure | Panel-data structure
practice: Split every variable into its unit average and the departure from it, and say which of the two your question is about.
diagnostic: the share of the variation of x that lies between units, and the rows each unit has
risk: a comparison of large units with small ones, read as what happens when a unit grows
after: ols.robust-standard-errors

--- v1
You have 400 schools over nine years and want to know what smaller classes do to test scores. What do you compute before any regression?

- [x] How much class size moves inside the schools. :: If almost nothing moves inside, the data cannot say what a change in class size does.
- [ ] The correlation of class size and score over all 3,600 rows. :: It mixes schools that have small classes with schools whose classes shrank.
- [ ] The average score of every year. :: It tells you about the years and nothing about class size.
- [ ] A test of whether the scores are normally distributed. :: Neither comparison needs normal scores.
hint: Ask where the movement of the regressor comes from.
explain: A question about change needs change in the data. Look for it before you fit.

--- v2
In a panel of 90 countries over 40 years, 98 % of the variation of trade openness lies between countries. What does that say about a regression on the 3,600 rows without country effects?

- [ ] It has 3,600 independent comparisons of open and closed. :: Openness hardly changes inside a country, so the rows repeat one another.
- [ ] It measures what happens when a country opens. :: That comparison has only 2 % of the variation here.
- [x] It is close to a comparison of 90 countries. :: Nearly all the weight sits on the averages. Each country is written down forty times.
- [ ] Nothing, since the share depends on the outcome. :: The share is computed from the regressor alone.
hint: The pooled slope weighs two comparisons by where x varies.
explain: With 98 % between units, the pooled regression is a cross-section in disguise. Its count of rows flatters it.

--- v3
"Firms with ten per cent more staff have five per cent higher sales. So a firm that hires ten per cent more staff will sell five per cent more." What is wrong?

- [ ] Percentages cannot be compared between firms. :: They can. The change of subject is the trouble.
- [ ] Sales should be regressed on the number of staff, not on its logarithm. :: The scale is not what separates the two sentences.
- [ ] Nothing, if the sample is large. :: More firms make the first sentence surer. They do not turn it into the second.
- [x] The first sentence compares firms, the second follows one. :: Large firms differ from small ones in much more than staff.
hint: Who is the subject of each sentence?
explain: "Has more" and "gets more" are two comparisons. A panel can make both, and you must say which one you made.

=== skill | panel.pooled-bias | Pooled-OLS bias
practice: Before running the pooled regression, write down whether units with a high x would have a high or a low y anyway.
diagnostic: the gap between the between slope and the within slope, and its sign
risk: a precise pooled slope whose sign belongs to the levels of the units and not to the effect

--- v1
You pool ten years of 500 shops and regress sales on opening hours. Large shops open longer. What do you do first?

- [ ] Add a dummy for each year. :: Year dummies remove what all shops share. The size of a shop is not shared.
- [x] Compute the slope inside the shops as well. :: If the levels lean on hours, it differs from the pooled one, and the gap shows by how much.
- [ ] Collect more shops until the interval is narrow. :: It would be narrow around the same mixture.
- [ ] Take logarithms of sales, to tame the large shops. :: The scale changes the units of the slope, not the fact that large shops open longer.
hint: Which shops have long hours, and would they sell more anyway?
explain: The level of a large shop is high and so are its hours. The pooled slope counts that as an effect of hours.

--- v2
Between 200 clinics, more nurses go with longer waiting times: slope +3.1. Inside clinics, waiting falls by 1.2 for each nurse added. What does the pair of numbers tell you?

- [ ] The data contradict themselves and cannot be used. :: The two slopes answer different questions, and both can be right.
- [ ] Nurses lengthen waiting in some clinics and shorten it in others. :: Neither slope splits the clinics by their effect.
- [ ] The slope between clinics is wrong because it uses only 200 points. :: It is computed correctly. It compares clinics that differ in more than nurses.
- [x] Clinics with long waits employ more nurses. :: So the levels lean upwards on x. The gap of 4.3 is that lean, seen from outside.
hint: Why does a clinic hire many nurses?
explain: The between slope holds the effect and the lean. The within slope holds the effect alone, if nothing else moved.

--- v3
"With 40,000 rows our pooled estimate is so precise that omitted firm traits cannot matter." What is wrong?

- [x] More rows shrink the interval, not the bias. :: The bias is the lean times the share of x between firms, and neither depends on n.
- [ ] Forty thousand rows are too few for such a claim. :: A million rows would have the same bias.
- [ ] Precision should be judged by the R squared. :: A high R squared would come from the levels themselves.
- [ ] Nothing, because precision means a small error. :: A standard error measures spread around the centre, not the distance of the centre from the truth.
hint: Which quantity in the bias formula depends on n?
explain: More rows make the pooled slope surer of the mixture it measures. They never turn the mixture into the effect.

=== skill | panel.within-estimator | The within estimator
practice: Subtract each unit's average, and print how many units moved and how the votes are spread before you read the slope.
diagnostic: the within movement of x in each unit, and the slope without the loudest one
risk: an effect of the few units that moved, reported as the effect in every unit

--- v1
A panel of 1,200 farms over six years has a level for every farm. Fertiliser use changed on 70 of them. What must the paper say?

- [ ] That the effect is estimated from 7,200 observations. :: Farms that never changed have no vote in the slope.
- [ ] That farms without a change were dropped, which biases the slope. :: Dropping them changes nothing in this regression.
- [x] That the slope rests on 70 farms. :: The answer is theirs, so say how they differ from the others. Whether it holds elsewhere is an argument, not a result.
- [ ] That fertiliser should be entered as an average over the six years. :: The average is exactly what the levels absorb.
hint: Which farms have departures of fertiliser that are not zero?
explain: The number of units that moved is the honest sample size of a within slope. Print it beside the number of rows.

--- v2
Pooled, a test score rises by 0.60 for each point of an ability survey. With pupil effects it rises by 0.15. The survey is known to be noisy. What do you look at?

- [ ] Whether pupil effects were entered as dummies or by subtraction. :: Both give the same slope to the last digit.
- [x] The slopes from short and from long changes. :: A reading error weakens short changes most, so a slope that grows with the distance points to it.
- [ ] Whether the score is normally distributed. :: Neither slope needs that.
- [ ] The number of pupils, which must be too small. :: A small sample makes the slope uncertain, not systematically lower.
hint: Movement grows with time. Does a reading error?
explain: Subtracting the average removes steady signal and keeps the error. Long changes hold more signal for the same error.

--- v3
"Firm fixed effects are included, so differences between firms cannot explain our result." What is wrong?

- [ ] Fixed effects only work with more than thirty periods. :: The slope is unbiased with two, if the errors are unrelated to x in both.
- [ ] Fixed effects should be entered as random. :: That would assume more, not less.
- [ ] Nothing, since each firm is compared with itself. :: With itself at another time, when other things may have changed as well.
- [x] Differences that change over time are still there. :: A new owner or a boom in one industry moves inside a firm, and stays in the error.
hint: The level holds what stands still.
explain: Fixed effects remove constant differences. The authors must still argue that nothing else moved together with x.

=== skill | panel.fe-inference | Fixed-effects inference
practice: Count what the levels used up, and let the errors of one unit be related across its years.
diagnostic: the free numbers behind the standard error, and the correlation of a unit's residuals from year to year
risk: a narrow interval that treats twenty years of one firm as twenty separate facts

--- v1
You have 50 states over 30 years, a level for each state, and residuals that repeat themselves from year to year. Which standard error do you report?

- [x] The one clustered by state. :: It lets all years of a state be related in any pattern, and 50 states are enough to judge it.
- [ ] The ordinary one, since the levels absorb what a state repeats. :: They absorb what is constant. A shock that fades slowly is not constant.
- [ ] The one that is robust to unequal variances. :: It still treats every year as a separate fact.
- [ ] The ordinary one divided by the root of 30. :: That would make the interval even narrower.
hint: What do the levels leave in the errors?
explain: A level removes the constant part of a unit. What wanders slowly around it remains, and ties the years together.

--- v2
One within slope has three standard errors: 0.017 ordinary, 0.041 robust to unequal noise, 0.052 clustered by firm. There are eleven firms. What does the ordinary one miss most?

- [ ] That the years of a firm repeat one another. :: That is the step from 0.041 to 0.052. Here it is the smaller one.
- [x] That some rows are far noisier than others. :: The step from 0.017 to 0.041 comes from unequal noise alone. The firm that moves most is also the noisiest.
- [ ] That eleven averages were estimated on the way. :: Counting them leaves 207 free numbers instead of 218. That is a matter of 3 %.
- [ ] That the slope itself is off centre. :: Standard errors measure spread, not bias.
hint: Follow the error from left to right. Where is the larger jump?
explain: Clustering by firm allows for both, unequal noise and related years. Print the robust error beside it, and you see which of the two your data have. With eleven clusters even 0.052 is rough, and a wild bootstrap is the next step.

--- v3
"We demeaned by firm and used the default standard errors. The levels are gone, so the errors are independent." What is wrong?

- [ ] Demeaning creates a new level in every firm. :: It removes the only one.
- [ ] The default errors need a sample of at least 1,000 rows. :: No number of rows makes related errors independent.
- [ ] Nothing, if x was demeaned as well. :: Demeaning x does not change how the errors are related.
- [x] Only what was constant is gone. :: Shocks that last several years still tie the rows of a firm together.
hint: Think of a strike whose effects fade over three years.
explain: The levels take out what lasts for ever. What lasts for a while is still there, and the default formula ignores it.

=== skill | panel.random-effects | Random-effects assumptions
practice: Say why the levels of the units should be unrelated to x, and print how much say the between slope has.
diagnostic: the share of each average that is kept, and the weight that the between slope gets from it
risk: a small standard error around a slope that borrows from differences between units

--- v1
A field experiment gave each of 80 villages a random dose of fertiliser each year for four years. You want the effect on the harvest. Which estimator do you prefer?

- [ ] Fixed effects, since villages differ in ways nobody measured. :: They do, but the dose was drawn by lot and has nothing to do with it.
- [ ] Pooled least squares, since the lottery makes everything independent. :: The slope is honest too, but it gives the noisy averages too much weight.
- [x] Random effects, since levels and doses are unrelated. :: The lottery makes them so. The between comparison is as honest as the within one, and using both is more precise.
- [ ] The slope between villages, since villages were randomised. :: The dose was drawn anew each year. The between slope alone would waste most of it.
hint: What does the assumption ask, and who guarantees it here?
explain: Random effects need levels that are unrelated to x in all periods. A lottery delivers that. Few other designs do.

--- v2
Random effects report 0.21 (0.03). The software prints: kept share of each average 0.41, weight of the between slope 0.62. What do you conclude?

- [x] Most of the answer compares unit with unit. :: With 62 % of the say, the between slope decides, and the assumption carries the result.
- [ ] The estimate is nearly the fixed-effects one. :: That would need a weight near zero.
- [ ] The standard error is too large, because 41 % is wasted. :: The share is what stays of an average, not what is lost.
- [ ] The levels are related to x, or the weight would be smaller. :: The weight depends on the noise and on where x varies, not on the lean.
hint: What is the slope a mixture of?
explain: A weight of 0.62 means that the assumption is doing the work. Show the within slope beside it.

--- v3
"Random effects have smaller standard errors than fixed effects in our data, so we prefer them." What is wrong?

- [ ] Standard errors of the two cannot be compared. :: They can, and by the model's formulas the comparison always comes out the same way.
- [ ] The difference should be tested first. :: A difference in precision is not evidence about the levels.
- [ ] Nothing: among unbiased estimators the most precise is best. :: Whether it is unbiased is exactly what has not been shown.
- [x] That is always so, and proves nothing. :: By the formulas of their own model, random effects always have the smaller error. The question is whether the levels are unrelated to x.
hint: What is the smaller error an error around?
explain: Precision is a virtue of an estimator that is centred on the truth. The standard error cannot tell you whether it is.

=== skill | panel.hausman | Hausman comparison
practice: Add the averages of the moving regressors, cluster by unit, and read their slopes as the gap between the two comparisons.
diagnostic: the slope of the unit average with its interval, and not only the p value of the test
risk: a choice made by a test that could not have seen the lean that hurts

--- v1
You have a balanced panel and want to know whether the slope between units equals the slope inside them. What do you run?

- [ ] Fixed effects and random effects, and compare their R squared. :: Fit says nothing about whether two slopes are the same.
- [ ] A test for unequal variances in the residuals. :: It asks about noise, not about slopes.
- [x] A regression with each unit's average of x added. :: Cluster it by unit. The slope of the average is the gap itself, with a standard error that allows related years.
- [ ] Pooled least squares, once with and once without year dummies. :: Neither run separates between from within.
hint: Which column carries the lean of the levels?
explain: The added average turns Hausman's test into one coefficient with a standard error, and it shows the size of the gap, not only a p value.

--- v2
The regression with averages prints: x 0.12 (0.02), average of x 0.45 (0.30). There are 25 units. What does the second line say?

- [ ] The levels are unrelated to x, since 0.45 is not significant. :: Not significant is not zero. The interval holds a gap many times the effect.
- [x] That 25 units cannot tell. :: The interval runs from about −0.15 to 1.05. The gap may be absent, or many times the effect.
- [ ] The effect of x is 0.57 and not 0.12. :: That is the between slope, not the effect inside units.
- [ ] The first line is biased by 0.45. :: The first line is the within slope, and the levels do not touch it.
hint: Read the interval, not the star.
explain: The gap is estimated from 25 points. Report 0.12 and say that differences between units could not be judged.

--- v3
"Hausman's test did not reject, so we switched to random effects and report their 95 % interval." What is wrong with the interval?

- [x] The same data chose the estimator. :: Leans that slip through the test are the ones that push random effects off centre. The interval does not know that.
- [ ] It should be a 90 % interval after a test. :: No fixed level repairs it. Its true coverage depends on the lean.
- [ ] It must be computed with the variance of fixed effects. :: That would repair neither the centre nor the selection.
- [ ] Nothing, because the test was run at 5 %. :: The level of the first test does not carry over to what comes after it.
hint: In which samples does the test let random effects through?
explain: Test first and choose after can cover the truth in half of the samples while promising 95 %. Decide on the estimator before you look.

=== skill | panel.dynamic-panel | Dynamic-panel identification
practice: Take changes, let levels from two years back and older speak for them, and check that the shocks carry nothing over.
diagnostic: the correlation of the residual changes at a distance of two years, and whether the estimate lies inside the bracket
risk: older outcomes used as innocent witnesses although shocks last for several years

--- v1
You estimate how much of last year's unemployment carries over, for 300 regions and seven years. Pooled least squares says 0.95, fixed effects 0.52. What do you do next?

- [ ] Report 0.52, since it controls for the regions. :: With so few rows, fixed effects lose a large part of the memory.
- [ ] Report the average of the two, which is 0.74. :: Both ends are biased by amounts that need not be equal.
- [ ] Add more regions until the two slopes agree. :: Neither bias depends on the number of regions.
- [x] Use older levels as instruments for the changes. :: Levels from two years back and older. A believable answer lies between the two biased slopes.
hint: One is too high and the other too low, for known reasons.
explain: The bracket tells you where to look. An estimate from the regions' own past can find the place inside it.

--- v2
A dynamic estimate prints the correlation of its residual changes: −0.35 at one year, and −0.11 at two years with a t ratio of −3.4. Which number matters?

- [ ] The first, because it is large and negative. :: Neighbouring changes share a shock. Honest shocks already give about −0.5 there.
- [ ] Neither, as long as Hansen's test passes. :: If all instruments fail in the same way, that test sees no conflict.
- [x] The second, because it should be zero. :: Shocks carry over, so levels from two years back are not innocent.
- [ ] Both, because residuals should never be correlated. :: Changes of independent shocks are correlated at one year by construction.
hint: Which two changes have no shock in common?
explain: Changes two years apart share nothing if shocks are fresh each year. A correlation there says that the past knows about the present shock.

--- v3
"Lagged growth is predetermined, so fixed effects handle it as they handle any regressor." What is wrong?

- [x] The average of the lag holds today's shock. :: It holds the shocks of nearly all the years. Subtract it, and a slice of today's stands in the regressor.
- [ ] Lagged growth must be measured in logarithms. :: The scale does not matter here.
- [ ] Fixed effects cannot be used with more than one regressor. :: They can. The trouble is what kind of regressor this is.
- [ ] Nothing, because the lag is older than the shock. :: It is older than its own year's shock. The average is not.
hint: What does the firm's average of the lag contain?
explain: Being older than the shock is enough for least squares without averages. Fixed effects need a regressor that is unrelated to the shocks of all years.

=== skill | panel.cluster-level | The level of clustering
practice: Ask who decided the regressor and for how long, and let that be the cluster, all periods together.
diagnostic: the memory of the regressor inside a unit, times the memory of the errors
risk: a law passed by fifty states, judged as if twenty thousand people had each passed their own
after: panel.fe-inference

--- v1
Schools were chosen to receive free lunches, and kept them for six years. You have the marks of 90,000 pupils in 240 schools, year by year. Where do you cluster?

- [ ] By pupil, since each pupil appears several times. :: Pupils of one school share the lunches and the shocks. That tie would be ignored.
- [x] By school, all years together. :: The school got the lunches, for good. There are 240 separate stories.
- [ ] By school and year, since lunches are recorded that way. :: They were decided once for all six years. Separate years would count one decision six times.
- [ ] Nowhere, because 90,000 pupils are plenty. :: The number of pupils does not make their schools separate.
hint: How many decisions were taken?
explain: The regressor remembers inside a school for six years. The errors of a school remember too. The cluster must hold all pairs where both do.

--- v2
A slope on a state law has an error of 0.010 clustered by state and year, and of 0.021 clustered by state. What does the gap tell you?

- [ ] The second is inflated by having only 50 clusters. :: Few clusters usually make the error too small, not too large.
- [ ] The law changes every year. :: Then the two errors would be close.
- [ ] The slope is biased by state shocks. :: The errors speak about spread. The slope is the same in both lines.
- [x] The law and the shocks both last. :: Longer than a year, each of them. The product of the two memories is what separate years leave out.
hint: Which related pairs does only the second one allow?
explain: Pairs of different years of one state. They matter only if both the law and the shock carry over, and here they do.

--- v3
"We tossed a coin for each of 30,000 patients in all 40 clinics of the country and cluster by clinic, to be safe." What is wrong?

- [ ] Forty clusters are too few. :: Few clusters are a second trouble. Here there is no reason to cluster at all.
- [ ] They should cluster by patient and clinic. :: The assignment was by patient, and each patient is one row. A robust error is enough.
- [x] No lottery was held over clinics. :: Clustering charges for one that never was. If the effect differs between clinics, the error can come out several times too large.
- [ ] Nothing: a larger error is always the honest one. :: An error that is far too large hides effects that are there.
hint: Who was assigned, and were the clinics sampled?
explain: The treatment was given person by person and every clinic is in the data. Neither the design nor the sampling was by clinic.

=== skill | panel.two-way-clusters | Two-way clustering
practice: Show the error by unit, by period and both ways, and compare with a t law whose freedom comes from the smaller number of clusters.
diagnostic: how much the error grows when rows of the same period are allowed to be related
risk: hundreds of firms counted as separate witnesses of the same twelve years

--- v1
Returns of 800 funds over nine years are regressed on their fees. Markets move all funds together, and their fees move together as well. What do you report?

- [ ] Errors clustered by fund, because there are 800 of them. :: It ignores that all funds live through the same nine years.
- [ ] Errors clustered both ways, compared with 1.96 as usual. :: The formula is right, but nine years are far from many.
- [x] Errors clustered both ways, read with 8 degrees of freedom. :: It allows both ties and admits that there are only nine years.
- [ ] Ordinary errors after adding a dummy for each fund. :: Dummies for funds do nothing about the year that all share.
hint: How many separate years are there?
explain: The smaller number of clusters decides how much the error itself can be trusted. Nine years give eight degrees of freedom.

--- v2
By firm the error is 0.020, by year 0.022, both ways 0.017. What do you make of the last number?

- [x] The subtraction is noisy here: print 0.022. :: More was taken out as counted twice than came in. The largest of the three is the careful choice.
- [ ] The two-way error is the most robust, so print 0.017. :: It is smaller only because of what the formula subtracts.
- [ ] There must be a mistake in the code. :: The formula adds two sums and takes away a third, so this can happen.
- [ ] Firms and years are unrelated, so either can be used. :: The numbers do not show that.
hint: What is subtracted in the two-way formula?
explain: The variance is firm plus year minus row. With few clusters the difference can come out too small, even negative.

--- v3
"A dummy for every year takes care of common shocks, so clustering by firm is enough." When is that wrong?

- [ ] Always, since dummies never change a standard error. :: They do change it, by removing the average shock of each year.
- [ ] When there are more firms than years. :: The numbers do not decide it.
- [ ] Never, because a year is constant for all firms. :: The year is the same for all. What it does to them need not be.
- [x] When the shock hits some firms harder. :: What is left still moves together. It costs you if the regressor has such years too.
hint: What does a year dummy subtract from each firm?
explain: It subtracts the same number from all. If the shock came with unequal force, the rest still ties the firms of that year together.

=== skill | panel.nickell-bias | Nickell's bias
practice: Count the rows per unit, compute one plus the memory over that count, and hold it against your standard error.
diagnostic: the number of rows per unit after the lag, and the slope in half of the panel
risk: a very precise estimate of a memory that is far too small
after: panel.dynamic-panel

--- v1
You have 8,000 households with 16 rows each and want the memory of their spending. You prefer to work without instruments. What do you report?

- [ ] The fixed-effects slope: 128,000 rows leave no room for bias. :: The rows per household decide the bias, and there are 16.
- [ ] The average slope of the two halves. :: That has twice the bias of the full panel.
- [x] Twice the full slope, less that of the halves. :: Half the rows double the bias, so this combination cancels it.
- [ ] The pooled slope, because it needs no averages. :: It takes the levels of the households for memory.
hint: How does the bias change when the rows are halved?
explain: The bias is about B/T. The full panel has B/16 and the halves B/8, so twice the first less the second leaves none of it. It needs households whose spending had settled before the study.

--- v2
Fixed effects on the same firms give a memory of 0.31 with 6 rows, 0.45 with 12 rows and 0.53 with 24. What is the most natural reading?

- [ ] The memory of these firms has grown over time. :: It may have, but a constant memory produces the same climb.
- [x] One memory near 0.6 and a shrinking bias. :: The steps 0.14 and 0.08 shrink the way B/T does when the rows double.
- [ ] Longer panels contain more persistent firms. :: They are the same firms.
- [ ] The estimates are too noisy to be compared. :: Nothing in the numbers says that. The climb is regular.
hint: Compare the size of the two steps.
explain: A bias of B/T falls by half each time T doubles, so the steps halve too. Follow them and you arrive near 0.6.

--- v3
"Our panel has 20,000 firms, so Nickell's bias is negligible." What is wrong?

- [x] The bias depends on the years per firm. :: And not on the number of firms. More of them only make it easier to see: the interval shrinks around a centre that stays put.
- [ ] The bias is negligible only above 100,000 firms. :: There is no such number of firms.
- [ ] The bias concerns only firms without a lag. :: It arises because there is a lag.
- [ ] Nothing, since fixed effects are consistent. :: Not with few rows and a lagged outcome.
hint: Which of n and T stands in the formula?
explain: Only T does. A huge panel of short histories gives a sharp picture of the wrong number.

=== skill | panel.instrument-count | Counting instruments
practice: Collapse the conditions or limit the lags, and print the number of instruments beside the number of units.
diagnostic: the ceiling of Hansen's J, which is the number of units, against the critical value it would need
risk: a p value of 1.000 that was certain before the data were seen
after: panel.nickell-bias

--- v1
Your software offers 190 instruments for 85 countries. Hansen's test gives p = 1.000. What do you do?

- [ ] Report it: the instruments are valid with near certainty. :: With 85 units J cannot exceed 85, and with 189 degrees of freedom that always prints as 1.000.
- [ ] Add the levels equations to gain more instruments. :: That would push the count further past the units.
- [ ] Drop countries until p falls below 0.90. :: Choosing the sample by the p value repairs nothing.
- [x] Collapse to about ten instruments and look again. :: Only then can the test say no, and the estimate stops leaning on accidents.
hint: What is the largest J that 85 countries can produce?
explain: The test had no way to reject. Fewer conditions give it back its voice.

--- v2
A table has 60 units. Column 1: 9 instruments, J p = 0.03. Column 2: 58 instruments, J p = 0.41. The estimate moves from 0.80 to 0.66. Which column do you trust?

- [x] Neither, for column 2 has gone blind. :: Column 1 shows a conflict that column 2 can no longer see. The rejection is the news. It did not go away, it became inaudible.
- [ ] Column 2, because its instruments pass the test. :: With 57 degrees of freedom J would have to pass 75.6, and with 60 units it cannot pass 60.
- [ ] Column 2, because more instruments use more information. :: They also fit the regressor by accident and pull the estimate towards fixed effects.
- [ ] Column 1, because its estimate is larger. :: Size is not a reason. And its test says that the conditions disagree.
hint: What could the test in column 2 have said at most?
explain: The first test had the power to reject and did. Find out which condition is false before trusting any column.

--- v3
"Hansen's test does not reject, so the lagged levels are valid instruments." The panel uses one lag per year. What is wrong?

- [ ] The test should be run at 1 %. :: A stricter level makes it even less likely to object.
- [ ] One lag per year is too many instruments. :: It may well be few. The trouble is that they are all alike.
- [x] If shocks last, these instruments all fail alike. :: Then they never contradict each other. The test looks for disagreement, not for truth.
- [ ] Nothing: validity is what the test is for. :: It can only find instruments that disagree with the others.
hint: What does the test compare each instrument with?
explain: Witnesses who tell the same false story agree perfectly. Look at the residual changes two years apart instead.

=== skill | panel.common-shocks | Unequal doses of common shocks
practice: Regress every unit on the average path and look at the slopes. If they differ, give each unit its own slope on the averages, or fit paths with own doses.
diagnostic: how strongly the yearly changes of two units still move together after year effects, against what unrelated units would show
risk: an effect that is only the difference in doses times the common shock
after: panel.within-estimator

--- v1
The slopes of 150 regions on the average path run from 0.2 to 2.1. Treated regions average 1.6, the others 0.8. After the common start date the average path is 3 points lower. The policy did nothing. What will the two-way estimate show?

- [ ] About zero, since year effects remove the fall. :: They remove the same fall from everybody. The difference in doses stays.
- [ ] About −3 points. :: That is the average fall. Year effects do take that one out.
- [x] About −2.4 points. :: The difference in doses, 0.8, times the fall of 3.
- [ ] About −4.8 points. :: That is the fall of the treated regions. The others fell by 2.4 as well.
hint: Which part of the common fall do year effects leave behind?
explain: What survives is the product of two differences: how much more the treated feel the shock, and how far it moved.

--- v2
With country and year effects a policy seems to cut emissions by 0.8. With an own slope for each country on the average emissions, the estimate is +0.3. With a second own slope, on the average of the policy variable, it is −0.02. What does the middle number tell you?

- [ ] That the policy raised emissions by 0.3, before a further control hid it. :: Then the last line would have to be wrong, and nothing suggests that.
- [x] That there is more than one common shock. :: One average can stand for one path only. The second average brings the second path.
- [ ] That own slopes use up too many degrees of freedom to be trusted. :: Then the last line, with twice as many slopes, would be even worse.
- [ ] That the truth lies between −0.8 and +0.3. :: Two wrong answers do not have to fence in the right one here.
hint: How many different paths can one average stand for?
explain: An average outcome is one path. When countries feel two shocks in different proportions, you need at least two averages.

--- v3
"The regression has country and year fixed effects, so global shocks are controlled for." What is wrong?

- [ ] Global shocks need a linear trend for each country instead. :: A trend is one path. The shock may bend, stop or turn.
- [ ] Nothing, provided that the errors are clustered by country. :: Clustering widens the interval. It does not move the centre.
- [ ] Global shocks cannot be controlled for at all. :: Own slopes on averages do it, if you can say why the averages see the shock.
- [x] Countries feel the same shock unequally. :: Year effects remove a shock only if it hits every country equally hard. What is left is each country's extra dose of it.
hint: What does a year effect assume about small and large open economies?
explain: One number for each year is one dose for everybody. A year effect is a promise about doses, and you can look at the slopes to see whether it is kept.

=== skill | panel.matrix-completion | Filling empty cells
practice: Say how the missing outcomes are filled, hide known cells in the shape of the real gap, and report the error of the fill there.
diagnostic: the path of the fill beside the real path, and the error on hidden cells at the ends of rows
risk: a perfect match of the past, or a good score on scattered cells, that promises too much
after: panel.common-shocks

--- v1
A state starts a policy in 2012. A mix of 45 other states, with weights of any sign and size, matches its path from 1980 to 2011 to the third decimal. What does the match tell you about the years after 2012?

- [x] Little by itself: 45 free weights can match any 32 numbers. :: Try the same mix on a state without a policy and look at its error after 2012.
- [ ] The fill after 2012 is exact to about the third decimal as well. :: The match was made on the past. Nothing forces the future to follow.
- [ ] The policy cannot have had an effect before 2012. :: That may be so. But the match does not show it, since it would match anything.
- [ ] The other states were not touched by the policy. :: The match says nothing about that. It has to be argued from the map and the law.
hint: How many numbers were matched, and with how many weights?
explain: With more weights than years a perfect past is free. Only cells that you hide yourself can tell how good the fill is.

--- v2
You complete a table by shrinking its singular values by λ. Here is the error on cells that you know and hid:

| λ | Hidden anywhere | Last five years hidden |
|---|---|---|
| 0.5 | 0.04 | 0.61 |
| 2 | 0.07 | 0.48 |
| 8 | 0.21 | 0.55 |

The policy began five years ago and is still in force. What do you use, and what error do you expect?

- [ ] λ = 0.5 and an error of about 0.04. :: That is the score of lonely holes with neighbours on both sides. Your holes are at the ends of rows.
- [x] λ = 2 and an error of about 0.48. :: Both are read from cells that lie where yours lie.
- [ ] λ = 2 and an error of about 0.07. :: The right λ with the wrong promise.
- [ ] λ = 8, which lies closest to country and year effects. :: It does, and it scores worse in both columns.
hint: Which column hides cells in the shape of your gap?
explain: A score is worth as much as the likeness between the cells you hide and the cells you need.

--- v3
"Weights on other regions give an effect of −3.1. A regression on the region's own past, learned from the same regions, gives −3.1 as well. Two independent methods agree." What is wrong?

- [ ] The second method cannot use other regions. :: It learns from them how later years follow from earlier ones.
- [ ] They should differ, since one uses rows and the other columns. :: That is what most people expect. The algebra says otherwise.
- [ ] Nothing. Agreement between methods is the best evidence there is. :: Only if the methods could have disagreed.
- [x] Without restrictions they are one product with its brackets moved. :: They had to agree, so the second method adds no evidence.
hint: Write both fills as products of the three known blocks.
explain: (CA⁺)B equals C(A⁺B). For a second opinion you need a method that believes something else, such as positive weights that add to one.
