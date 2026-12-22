=== skill | design.randomisation-inference | Randomisation inference
practice: Shuffle the treatment exactly as it was tossed, recompute a t statistic each time, and count your own toss among the shuffles.
diagnostic: the rule of the draw: which units were tossed, inside which blocks, and what the rule kept fixed
risk: a shuffle that breaks the pairs or the villages of the real draw and so tests an experiment that nobody ran
after: did.counterfactual-trend

--- v1
Eight schools form four pairs. A coin chose one school of each pair for a reading programme. You want an exact test. What do you shuffle?

- [x] The labels inside each pair, which gives 16 worlds. :: These are the worlds that four coins can make, and no others.
- [ ] All eight labels freely, which gives 70 worlds. :: Most of them treat both schools of some pair, which the coins could never do.
- [ ] The scores of pupils between schools. :: Pupils were not tossed. Moving them destroys what pupils of one school share.
- [ ] Nothing, because eight schools are too few for a test. :: The test is exact at any size. Few schools only limit how small p can become.
hint: In how many ways can four coins fall?
explain: Four coins make 16 worlds, so the smallest two-sided p-value is 2 in 16. This design can never reach 5 %, and you can know that before the programme starts.

--- v2
By lot, 270 of 300 firms get a training. Shuffling the difference in mean profits gives p = 0.03. Shuffling its t statistic gives p = 0.19. What do you look at?

- [ ] The number of shuffles, which must differ. :: More shuffles make a p-value steadier. They do not move it from 0.19 to 0.03.
- [ ] Whether profits follow a normal law, which the t statistic needs. :: Not here. Its reference is the shuffle and not a table.
- [ ] The code, because exact tests must agree. :: Both are exact for a programme that does nothing to anybody. They differ when it does something.
- [x] The spread of profits in the 30 firms without training. :: If it is larger than among the others, a raw shuffle expects too little noise in the small arm.
hint: What does a shuffle assume about the two arms?
explain: A shuffle mixes the arms and gives both the same spread. Dividing by a standard error that keeps them apart makes the test speak about the average.

--- v3
"We repeated the draw until incomes were balanced. Then we shuffled the labels 10,000 times and found p = 0.30." What is wrong?

- [ ] A draw must never be repeated. :: It may, if the rule was fixed before the first draw.
- [ ] 10,000 shuffles are too few to trust a p-value of 0.30. :: They fix it to about half a point.
- [x] The shuffles should have been repeated until incomes were balanced, too. :: The real draw could only be a balanced one, and so must its copies.
- [ ] Nothing. Balance makes the ordinary shuffle more exact. :: It makes it blind: gaps look more ordinary than they are.
hint: Could the real draw have produced every one of the 10,000 shuffles?
explain: Balanced draws scatter less. Measured against all draws, a real effect hides among gaps that this design could never have made.

=== skill | design.missing-outcomes | Whom the coin covers
practice: Count everybody who was tossed, compare the shares that were seen at the end, and print the interval that the missing leave open.
diagnostic: the share seen in each arm, and what was known before the toss about those who were seen
risk: a comparison of those who answered, when the treatment itself helped to decide who answers
after: design.randomisation-inference

--- v1
A lottery gives a course to 1,000 of 2,000 unemployed people. A year later 70 % of the winners have a job and 62 % of the losers. You want the effect on wages. What do you do?

- [ ] Compare the wages of those who have a job. :: The course helped to decide who has one, so these are two different kinds of people.
- [ ] Drop 8 working winners in 70 at random, and compare. :: Equal numbers are not equal people. Nobody says that the newcomers are average.
- [x] Compare twice: without the best 11 % of the winners' wages, and without the worst. :: Eight in 70 work because of the course. The effect on those who work either way lies between the two results.
- [ ] Give everybody without a job the average wage. :: That invents wages for the very people about whom you know nothing.
hint: Who has a wage because of the course?
explain: The lottery made winners and losers alike, and not those of them who work. Eight in 70 is 11 %. Cut it off at the top, then at the bottom, and print both.

--- v2
| | Meals | No meals |
|---|---|---|
| Children tossed | 500 | 500 |
| Tested at the end | 451 | 449 |
| Mark before the toss, of those tested | 47.8 | 50.1 |

The standard error of the difference in the last row is 0.6. What do you conclude?

- [ ] All is well, since equally many were tested. :: The numbers are equal and the children are not.
- [ ] The toss was unfair, and the trial is lost. :: It was fair to the 1,000. Something happened between the toss and the test.
- [x] Different children left the two arms. :: The coin makes marks before the toss equal among all 1,000. Among those tested they are nearly four errors apart.
- [ ] Two more children were tested with meals, which explains it. :: Two children cannot move an average by 2.3 marks.
hint: Which of these numbers was fixed before the toss?
explain: The meals seem to have kept weak children, while strong ones left. Equal counts hide such a trade. Say so on the first page, and go and look for the missing.

--- v3
"A tenth of the answers were missing in each arm. We filled them in with the average of the arm, so that no one is lost." What is wrong?

- [ ] They should have used the median of the arm. :: That is the same assumption in another dress.
- [x] It assumes that the silent are like those who answered. :: This is the one thing nobody knows. The difference stays what it was, and only looks more certain.
- [ ] They should have used one average for both arms. :: Then a part of the effect is filled away as well.
- [ ] Nothing, as long as both arms are treated in the same way. :: The same rule in both arms does not make the leavers alike.
hint: What does the filled table claim about people whom nobody has seen?
explain: Averages in the holes give back the difference among those who answered, with too small a standard error. Find a part of the silent ones by lot, or print the interval.

=== skill | design.precision-and-power | Precision and power
practice: Toss inside blocks, give each arm its own line on the controls, and size the study by the units that are tossed.
diagnostic: the smallest effect the design can see, beside the smallest effect that would change a decision
risk: a study that could only have seen a very large effect and prints "no effect" when it sees none
after: design.randomisation-inference

--- v1
A trial was tossed over 30 schools, and 20 pupils were asked in each. There is money for 600 more interviews. How do you use it?

- [ ] Ask 20 more pupils in each of the 30 schools. :: They share teachers with those you asked. Each school soon has nothing new to say.
- [x] Add 30 schools with 20 pupils each. :: New tosses shrink the noise that pupils of one school share.
- [ ] Ask the same pupils twice. :: That sharpens each answer and leaves the noise between schools as it was.
- [ ] Give the programme to more of the 30 schools. :: Fifteen against fifteen is already the best split for equal spreads.
hint: How many people is a whole school worth when pupils correlate at 0.1?
explain: With a correlation of 0.1 a school is never worth more than ten independent pupils. Precision is bought with schools.

--- v2
One clinic in ten gets a new booking system, by lot. The plain difference in visits is 3.1 with a standard error of 1.9. With last year's visits as a control it is 2.8, with a standard error of 2.9. What do you look at?

- [ ] Whether the lot was honest, since a control must not change the estimate. :: It moved by less than one standard error. That is what controls do after any toss.
- [ ] Whether there are enough controls. :: Adding more of them in the same way repeats the fault.
- [ ] Nothing. The larger standard error is the honest one. :: It is honest about a poor estimate. A line for each arm gives a better one.
- [x] Whether last year's visits predict as well in the treated clinics. :: If the slopes differ, the control uses the slope of the large arm, and the small arm needs its own.
hint: Which arm does the regression listen to?
explain: With unequal arms the usual control can add noise. Interact it with the treatment, centred over all clinics, and it cannot in large samples.

--- v3
"Sixteen villages, p = 0.40: the well had no effect on school days." The study could see effects of 0.6 standard deviations and larger. What is wrong?

- [ ] A p-value of 0.40 means that the well works with a chance of 60 %. :: A p-value is not the chance of anything about the well.
- [ ] School days should have been measured in logarithms. :: That would not make 16 villages see more.
- [x] It would also have missed an effect of 0.3, large for a well. :: Silence from a deaf instrument is not evidence of silence.
- [ ] Nothing. Above 5 % means no effect. :: Above 5 % means that this study could not tell.
hint: Which effects would have been found, had they been there?
explain: Print the interval and the smallest detectable effect. "No effect" needs an interval that excludes every effect worth having.

=== skill | design.local-lines | Local lines at a cut-off
practice: Fit a straight line on each side of the cut-off, in a window, with weights that fall to zero at its edge, and read the jump where they meet it.
diagnostic: the picture of narrow bins with an edge on the cut-off, before any curve is drawn
risk: people far from the cut-off who move the estimated jump through a global curve
after: design.precision-and-power

--- v1
Firms with 50 workers or more must offer training. You have 8,000 firms with 5 to 2,000 workers and want the effect on wages. How do you start?

- [x] Draw wages in narrow bins, then fit a line on each side of 50. :: The question is about firms near 50, and only they can answer it.
- [ ] Regress wages on a dummy for 50 or more and on size, over all firms. :: One straight line for 5 to 2,000 workers is a strong claim, and the giants decide where it runs.
- [ ] Compare firms with 50 to 100 workers with firms that have 20 to 49. :: Wages climb with size, so this counts the climb as an effect.
- [ ] Match each firm above 50 with a similar one below. :: Size decides about the duty, so no firm above 50 has a twin of its size below.
hint: Who can say something about the step from 49 to 50?
explain: Look first, then stay near. Lines take out the climb on both sides, and what is left at 50 is the step.

--- v2
A fit of degree 4 over all firms puts the jump in wages at 6 %. Lines in a window of 15 workers put it at 1 %. What do you look at?

- [ ] The R² of both fits. :: It describes firms of all sizes. The step concerns those near 50.
- [ ] The number of firms behind each fit: 8,000 against 900. :: More firms do not help when they answer another question.
- [x] How the global estimate moves with degree 3 and 5. :: If it jumps about, the firms with 5 and 2,000 workers are making it.
- [ ] Whether wages should be in logarithms. :: It may help the global curve a little, but it does not tell you who decides the jump.
hint: Whose votes make up the 6 %?
explain: A global curve gives votes to firms far from the step. An estimate that depends on its degree shows that they are using them.

--- v3
"Pupils above the line have richer parents and better marks than pupils below it, and they do more sport. We used the design all the same." What is wrong?

- [ ] The two groups have to be alike before they can be compared. :: Not here. The lines on both sides follow whatever changes smoothly with the score.
- [ ] The three traits belong in the regression, or the jump is biased. :: They may make it a little calmer. If they are smooth at the line, they do not move it.
- [x] Nothing, if none of these traits jumps at the line itself. :: A trait may climb with the score as it likes. Only a step at the line would tell against the design.
- [ ] The window should be so narrow that the groups are alike. :: No window makes them alike. Near the line the differences shrink, and the lines take out the rest.
hint: What does the design claim about pupils far from the line?
explain: Above and below stand different people, and nobody claims otherwise. The question is whether they part at the line. Draw every trait against the score and look for a step.

=== skill | design.window-and-bias | Window, bias and honest intervals
practice: Choose the window by a rule you can name, print the bias-corrected interval, and show half and twice the window beside it.
diagnostic: the jump at half and at twice the chosen window, against the standard error
risk: an interval that is narrow because the window is wide, and is centred beside the truth
after: design.local-lines

--- v1
Software picks a window of 12 points by minimising the mean squared error, and fits lines. Which interval do you print?

- [ ] The estimate plus and minus 1.96 standard errors. :: At this window the bending costs about half a standard error, so this covers in 92 % of samples and not in 95 %.
- [ ] The bias-corrected estimate with the old standard error. :: The estimate of the bias has noise of its own, and this interval forgets it.
- [ ] The one from the widest window, because it is the shortest. :: Short is no virtue in an interval that stands in the wrong place.
- [x] The bias-corrected one, with the standard error that goes with it. :: It pays for removing the bias and covers as it promises.
hint: What is the bias worth at the best window for the estimate?
explain: The window that is best for the estimate leaves a bias of half a standard error. Correct it and widen the interval, or use 2.18 with a bound on the bend.

--- v2
| Window | Jump | Standard error |
|---|---|---|
| 5 | 0.9 | 0.8 |
| 10 | 1.1 | 0.5 |
| 20 | 1.9 | 0.3 |
| 40 | 3.2 | 0.2 |

What do you read from this table?

- [ ] The effect is about 3, because the last row is the most precise. :: Precise about a jump between two lines that no longer follow the curves.
- [x] In the wide windows the lines have left the curves. :: The jump grows with the window. Luck alone would not push it in one direction by many standard errors.
- [ ] The rule does not matter, since every row is positive. :: Between 0.9 and 3.2 lies the whole story of the paper.
- [ ] The average of the rows, 1.8, is the best summary. :: It averages an honest noisy number with a calm wrong one.
hint: What should happen to the estimate if only luck changed between the rows?
explain: The two narrow rows agree with each other. From 20 points on, the lines have left the curves.

--- v3
"We tried windows from 4 to 30 points and report the one with the clearest effect." What is wrong?

- [ ] They should have tried windows up to 60 points. :: A longer search makes it worse.
- [ ] They should report the window with the smallest standard error. :: That is always the widest, where the bias is largest.
- [x] The window was chosen by the result it gave. :: Among many windows some show a clear effect by luck. The p-value means nothing.
- [ ] Nothing, because all windows lie near the line. :: Nearness is not the point. The choice was made by looking at the answer.
hint: What decided about the window?
explain: Fix the rule before you see the jump. Then show the other windows, so that everyone can see how little or how much they matter.

=== skill | design.manipulation | Who knew the line
practice: Ask how the score was made and who knew the line, then test the density and every fact from before for a jump.
diagnostic: the jump at the line of things that were fixed before the score, beside the histogram
risk: a smooth histogram that hides a swap of the well connected for the others
after: design.window-and-bias

--- v1
Farmers with less than 10 hectares receive a subsidy. The land register was updated after the law was announced. What do you do first?

- [ ] Estimate the jump at 10 hectares and report it. :: Farmers had a reason and an occasion to change their entry.
- [x] Look for the register from before the announcement. :: The old entries could not know the line, so they are the honest score. A histogram around 10 shows what happened since.
- [ ] Leave out all farms between 5 and 15 hectares. :: Then the lines reach across a hole so wide that nothing about 10 is left.
- [ ] Control for the region and the kind of crop. :: The entries were changed farm by farm, for reasons that neither explains.
hint: Who could move the score, and when did they learn of the line?
explain: Timing decides. A score fixed before anybody knew the line is honest, and it can serve as an instrument for the new one.

--- v2
| At the line | Jump | Standard error |
|---|---|---|
| Density, in logs | 0.02 | 0.09 |
| Father's income | 6.1 | 1.2 |
| Child's grade a year later | 0.8 | 0.2 |

Which conclusion fits?

- [x] The grades cannot be read as an effect. :: Richer children stand just above the line. Income was fixed before, and it has no business jumping.
- [ ] The density is smooth, so the effect on grades stands. :: A swap leaves the density smooth. The second row shows that somebody was swapped.
- [ ] The programme raised the incomes of the fathers. :: It was measured before the programme began.
- [ ] The three jumps should be averaged. :: They answer three different questions.
hint: Which of the rows can the programme not have changed?
explain: One jump in something from before is enough. The density says how many stand on each side and never who.

--- v3
"There is a heap above the line, so we dropped everybody within one point. The effect did not change, so there was no manipulation." What is wrong?

- [x] A stable estimate does not undo the heap. :: The heap shows that people were moved, perhaps from further away than one point. The estimate only says that the nearest few do not drive it.
- [ ] Dropping people near the line is never allowed. :: It is a common check. It just does not prove what is claimed here.
- [ ] They should have dropped people within ten points. :: That opens a hole which the lines must guess across.
- [ ] Nothing. A stable estimate rules out manipulation. :: A heap is the direct evidence, and it is there.
hint: What does the heap itself say?
explain: A donut tells you whether the nearest points carry the result. It does not undo the sorting, and it says nothing about people who were moved from outside the hole.

=== skill | design.fuzzy-and-kinked | Lines that nudge and rules that bend
practice: Divide the jump of the outcome by the jump of the treated share, and test values of the effect instead of trusting the ratio.
diagnostic: the jump of the treated share at the line, with its own standard error, inside the window
risk: a ratio over a small and noisy jump, or a plain curve that passes for a kink
after: design.manipulation, iv2sls.instrument-relevance

--- v1
At 50 points students are offered a tutor. The share with a tutor jumps from 10 % to 35 %, and grades jump by 0.5. What do you report?

- [ ] A tutor raises grades by 0.5. :: Only a quarter of the students at the line changed anything because of the offer.
- [x] A tutor raises grades by 2.0 for those the offer moved. :: 0.5 over 0.25. The sentence says for whom: students at the line who took a tutor because of the offer.
- [ ] The grades of students with a tutor less those without. :: They chose for reasons of their own, and the good or the desperate choose tutors.
- [ ] Nothing, because the line does not decide who gets a tutor. :: It decides for a quarter of them, and that is enough for a ratio.
hint: Who produced the jump of 0.5?
explain: The offer reaches everybody above the line, but only the moved ones can have caused the jump. Divide by their share.

--- v2
In a window of 900 people the treated share jumps by 0.06 with a standard error of 0.03. The outcome jumps by 1.2 with a standard error of 0.7. What do you look at before the ratio of 20?

- [ ] The size of the whole file, which has 60,000 people. :: Only the 900 in the window know anything about the line.
- [x] The jump of the share, whose t is only 2. :: The ratio divides by something close to noise. Give the set of effects that survive a test instead. It may have no end.
- [ ] A smaller window, so that the comparison is cleaner. :: It would leave even fewer moved people, and the ratio would swing more.
- [ ] The outcome in logarithms, to tame the ratio. :: The trouble is the denominator.
hint: What are you dividing by?
explain: A fuzzy design is an instrument. With so faint a first stage the usual interval fails, and an honest one will be very wide.

--- v3
"Weeks out of work bend at the cap of the benefit with t = 4.8, so benefits matter." Lines were fitted within a wide window. What is wrong?

- [ ] A kink needs a t above 5. :: No threshold helps when the estimate stands in the wrong place.
- [ ] A kink in a rule can never identify an effect. :: It can, if nothing else bends there and the curve is accounted for.
- [ ] Nothing: 4.8 is far above 1.96. :: The t measures luck, and here the curve is the problem.
- [x] Any smooth curve looks bent to two straight lines. :: For a kink the errors of the two sides add up. Parabolas, or kinks at places without a rule, would show it.
hint: What would the lines say at a wage where no rule changes?
explain: For a jump the bending of the two sides cancels. For a kink it adds up. Compare with fake kinks before you believe a real one.

=== skill | design.synthetic-control | Synthetic control
practice: Print the recipe of the ghost and its misses in every earlier year, and count the years against the donors before you praise the fit.
diagnostic: the misses before the law, year by year, beside the number of years and of donors
risk: a perfect fit over a few years that learned the donors' noise, or a donor with a law of its own
after: design.fuzzy-and-kinked, did.parallel-trends

--- v1
One region raises its minimum wage. You have 25 other regions and 30 years of data before the change. How do you start?

- [ ] Average the 25 regions and compare. :: The average region may react to booms and slumps in quite another way.
- [x] Drop regions with new wage laws, then fit positive weights. :: A clean list of donors first. Thirty years are enough to tell likeness from luck.
- [ ] Take the one region whose wages were closest last year. :: One year says little about how it moves with the others.
- [ ] Regress on all 25 regions without limits on the coefficients. :: That fits the past and leans on regions with a minus sign.
hint: Whom would you not want in the mixture?
explain: The donors come first and the weights second. No weight can clean a donor that passed the law as well.

--- v2
| | Ghost A | Ghost B |
|---|---|---|
| Donors | 80 | 12 |
| Years before the law | 5 | 35 |
| Usual miss before it | 0.1 % | 0.9 % |

Which ghost do you trust more?

- [ ] A, because its miss is nine times smaller. :: Eighty weights can match five numbers by luck.
- [ ] A, because it can choose from more donors. :: More donors make it easier to match noise when the past is short.
- [ ] Both alike, since both misses are below 1 %. :: The same miss means something different after 5 and after 35 years.
- [x] B, because its fit held for 35 years. :: What was matched for so long is likeness and not noise.
hint: How many numbers were matched, and how many weights were free?
explain: The part of the error that comes from old noise is averaged over the years before the law. A long past makes it small.

--- v3
"The best mixture stays 20 % below our city in every year before the law, so we report the gap after the law, 27 %." What is wrong?

- [ ] The report should print the ratio of the two gaps, 27 over 20. :: A ratio of two misses is not an effect.
- [x] Most of the 27 % was there before the law. :: The ghost never resembled the city, and its gap measures that.
- [ ] More donors would close the gap. :: Only if one of them stood above the city.
- [ ] Nothing, because all weights are positive. :: Positive weights keep you honest. They do not make a bad fit good.
hint: What would the report have said a year before the law?
explain: A ghost that misses before the event says that the method does not apply. Take the level out and say so, or stop.

=== skill | design.placebo-inference | Placebo inference
practice: Choose the statistic from the number of years and donors, give the law to every donor and to earlier years, and print the rank.
diagnostic: the treated unit's rank among all units, by a statistic that was chosen beforehand
risk: a tiny denominator that ranks an ordinary unit above the treated one, or a rank read as if a coin had been tossed
after: design.synthetic-control, design.randomisation-inference

--- v1
You have 40 donors and 8 years before the reform. Several donors are matched almost exactly in these years. Which statistic do you use for the placebo test?

- [x] The size of the gap after the reform. :: With more donors than years the fit before is mostly luck and should not be divided by.
- [ ] The miss after over the miss before, as in most papers. :: Donors that were matched by luck have denominators near zero and jump to the top.
- [ ] Both, and report the smaller p-value. :: Choosing by the result spoils any p-value.
- [ ] The t statistic of the gap. :: There is one treated unit. No standard error comes with it.
hint: What does a perfect fit over 8 years mean with 40 donors?
explain: The ratio was made for units that never fit. Here the trouble is the opposite. Say so before you look, and print the other statistic as well.

--- v2
A placebo picture shows the gaps of 30 regions. The treated one lies inside the bundle for three years and leaves it in the fourth. What do you look at?

- [x] What happened in that year, to the region and to its donors. :: Three quiet years and a sudden gap point to an event of that year.
- [ ] The p-value of the fourth year alone. :: It was picked because it is the largest.
- [ ] A shorter list of donors, so that the region stands out more clearly. :: Leaving out the unruly ones makes anybody stand out.
- [ ] The average over the four years, and nothing else. :: It should be printed, but it hides exactly this question.
hint: The law is three years old when the gap opens. What is new?
explain: The placebo says that a gap is unusual, never why. The calendar has to agree with the story.

--- v3
"The gap ranks first of 21, so p = 0.048. A random draw would give this in only 5 % of cases." What is wrong?

- [ ] One over 21 is not 0.048. :: It is.
- [x] It is a rank and not an error rate. :: Nobody drew the treated region at random. The equal chances are an assumption, and the sentence should say so.
- [ ] A rank of one needs at least 100 donors. :: With 20 donors a rank of one is all you can ask for.
- [ ] Nothing. That is what a p-value is. :: It would be, had there been a draw.
hint: Where is the coin?
explain: Say what it shows: if the law did nothing, this region would be the oddest of 21. How odd that is depends on how the region came to pass the law.

=== skill | design.synthetic-did | Both sides of a double difference
practice: Fit the places and the years, print both sets of weights and all four corners, and say which side did the work.
diagnostic: how far the mixture of places runs from the treated one, and which years before the law stand in for those after it
risk: year weights that lean on a strange year of the treated place, or donors with the same policy
after: design.placebo-inference

--- v1
A mountain region cuts its train fares. Snow fills its trains more than those of other regions, and the three winters after the cut were snowy. With equal weights on all regions and winters the cut brings 12 % more travellers. What helps?

- [x] Weigh the earlier winters until they were as snowy. :: That closes one side of the product, and one side is enough. Regions that love snow as much would do it, too.
- [ ] Add more regions, above all some without much snow. :: Their average gets calmer. It still does not react to snow.
- [ ] Take a longer past, with all winters alike. :: The average winter stays less snowy than the three after the cut.
- [ ] Take out a level for each region. :: Levels are gone already. A reaction to snow is not a level.
hint: The miss is how much the regions differ times how much the winters differ.
explain: The comparison lends the region an average reaction in winters that were not average. Repair the regions or the winters. Fit both if you can, and print what each did.

--- v2
A port town makes childcare free from 2016. With both sides fitted, 3.4 points more mothers work. The method puts 84 % of the past on 2015, when a strike had closed the town's largest employer. What do you do?

- [ ] Keep 3.4, since the method chose its years without your help. :: It chose them from the donors, who had no strike.
- [ ] Look for the mistake in the code. :: Much weight on the last year is usual when an outcome moves slowly.
- [ ] Go back to equal weights, where the strike does no harm. :: It is one year in fifteen there. The harm is smaller and still there.
- [x] Fit again without 2015, and tell the reader about the strike. :: The base was a bad year of the town itself. Print both numbers.
hint: Who chose 2015, and what did they know about the town?
explain: Year weights come from the donors' paths. The treated place can have a year that no donor had, and then part of the effect is only the return to normal.

--- v3
A region lies far above all its donors. The ghost reports +6, the corrected ghost +1, and the negative weights of the correction add up to −1.4. What do you print?

- [ ] +6, because its weights are all positive. :: Positive weights cannot reach the region. Much of the 6 was there before the law.
- [ ] +3.5, halfway between the two. :: The middle of a known failure and an extrapolation has no meaning.
- [x] +1, with the −1.4 printed beside it. :: The reader sees that the answer lies beyond the donors, and how far. The misses before the law belong there, too.
- [ ] +1, and no more, because the past is matched now. :: It is matched by a line drawn into empty space. That has to be said.
hint: What did the correction use to reach a place that no mixture reaches?
explain: A correction is better than a ghost that cannot reach the region, and it asks for more trust. Print the price together with the answer.

=== skill | design.conformal-policy | The years as the coin
practice: Take the supposed effect away, fit on all years, slide the window of the law round the row, and keep the effects that do not stand out.
diagnostic: the years that had a say in the weights, and 1/T, the smallest p-value there can be
risk: weights fitted on the past alone, which make every later year look like an effect
after: design.synthetic-did

--- v1
A city has data for eleven years before a curfew and for one year after it. You want a test over the years at 5 %. What do you say?

- [ ] Fit on the eleven years and compare the twelfth with them. :: The twelfth would look strange without a curfew, and 1/12 stays the least.
- [ ] Take more donors, then p can be smaller. :: Donors make a better ghost. The coin here has as many sides as there are years.
- [ ] One year with a curfew is too short for any test. :: One is enough after a long past. With 19 before it, 1/20 can be reached.
- [x] It cannot be had. No p-value can lie below 1/12. :: The curfew's year can at best be the strangest of twelve.
hint: How many windows are there to count?
explain: The smallest p-value is one over the number of years. Know it before you begin. If there are many donors, let the places be the coin instead.

--- v2
You want to know whether an effect of −10 on traffic is still possible after a new port fee. What is the first step?

- [ ] Fit the ghost on the years before the fee and see whether the gap is near −10. :: The later years had no say, so their misses are too large.
- [ ] Fit on all years as they are, and look for a gap of −10. :: That tests an effect of zero, and the ghost has bent towards the fee.
- [x] Add 10 to the years with the fee. Then fit the ghost on all years. :: If the effect is −10, this is traffic without a fee, and all years are alike.
- [ ] Leave out the years with the fee. :: Then there is nothing left to test.
hint: Under which numbers would all years be alike?
explain: Each supposed effect gets its own data, its own fit and its own p-value. Those with a p-value above 5 % form the interval.

--- v3
A city caps its rents in the middle of a housing panic. Over 40 years the window of the cap stands out, p = 0.03. What does this p-value not cover?

- [ ] That the ghost may fit badly. :: The count over years allows for a bad fit, if the years are alike.
- [ ] That there are only four donors. :: It allows for few donors, too.
- [x] That the panic brought the cap. :: The window of the cap begins in a strange year by design. It would stand out without a cap.
- [ ] That rents are not normally distributed. :: No distribution was assumed anywhere.
hint: When is a date a coin?
explain: The years are alike only if the date of the law has nothing to do with the outcome. Here the outcome chose the date.
