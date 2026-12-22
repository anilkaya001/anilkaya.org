=== skill | did.counterfactual-trend | Counterfactual trends
practice: Write in words the outcome the treated would have had, at the same date and without the treatment, before you compute anything.
diagnostic: the change of the treated group beside the change that is borrowed for it
risk: a change that was coming anyway, printed as an effect
after: ols.robust-standard-errors

--- v1
A town lowers its bus fare in May. In June it counts 12 % more passengers than in April. What do you look for before you credit the fare?

- [ ] A larger count, to be sure of the 12 % :: Counting better makes the 12 % more certain, not more causal.
- [ ] The number of passengers in June in towns without a cut :: It mixes in how large those towns are. Their change is what you can borrow.
- [x] The change from April to June in towns without a cut :: That is a stand-in for what this town would have seen without the cut.
- [ ] The same town's figure for March, as a second "before" :: Useful for the trend, but it still says nothing about what else happened in May.
hint: What else changes between April and June?
explain: June brings visitors and good weather to every town. The change elsewhere shows how much of the 12 % was coming anyway.

--- v2
A firm trains its weakest sales team. Afterwards that team sells 90 units a head and the untrained teams sell 100. The manager reads: "Training costs ten units a head." What should you look at?

- [ ] Whether ten units is a statistically significant difference :: A precise gap is still a gap between two different teams.
- [ ] Whether some of the other teams were trained elsewhere before :: Worth a question, but it is not what makes this comparison fail.
- [ ] How the trained team compares with the best team alone :: That makes the comparison less fair, not more.
- [x] What that team would sell today without the training :: It was behind before. The gap of ten holds the old gap as well as the effect.
hint: Why was this team chosen?
explain: The comparison is the effect plus the gap that was there anyway. The team was chosen because the gap was there.

--- v3
"We compared the same shops before and after the law, so every difference between shops is removed and the change is the effect." What is wrong?

- [ ] Shops cannot be compared with themselves: one shop is not a sample. :: They can, and it removes a lot. It does not remove time.
- [x] It removes what never changes, not what changed that year for other reasons. :: The missing column is the same shop today without the law, not the same shop last year.
- [ ] The change should be in per cent. :: A change of scale does not separate the law from everything else that happened.
- [ ] Nothing, if the same shops answer both times. :: The same shops live through the same boom.
hint: Is last year the same as today without the law?
explain: Before and after equals the effect plus the change that was coming anyway. A comparison group is there to measure that second part.

=== skill | did.two-by-two-did | The 2x2 DiD estimator
practice: Print all four averages, then the two changes, then their difference, in that order.
diagnostic: which of the two changes makes the estimate
risk: an effect made by a fall in the comparison group that nobody explains

--- v1
You have average rents before and after a rent law, for the city that passed it and for a city that did not. Which table do you put in the report?

- [ ] The difference in differences with its standard error :: A reader cannot see whose change produced it.
- [ ] The two averages after the law, since that is when it works :: They hide how different the cities were before.
- [x] All four averages, both changes, and then their difference :: The reader sees the size of each change and can judge which one needs a story.
- [ ] The two changes in per cent, to make the cities comparable :: That is another assumption about what is parallel, and it should not be slipped in by the layout.
hint: Two designs can give the same number for very different reasons.
explain: An effect of +3 can be a rise of 3 here or a fall of 3 there. The four averages tell you which, and so which question to ask next.

--- v2
Treated clinics: waiting time 40 days before, 38 after. Control clinics: 30 before, 36 after. What deserves your attention first?

- [ ] The treated clinics start 10 days worse: the groups cannot be compared. :: Different levels are allowed. The method borrows a change, not a level.
- [ ] The treated change of −2, which is the effect. :: It is the effect plus whatever would have happened anyway.
- [ ] Nothing: −8 is large enough to be convincing. :: Size does not say where a number comes from.
- [x] The controls' rise of 6, most of the −8: why did it happen? :: If that rise was special to the control clinics, there is little effect left.
hint: Split −8 into the two changes.
explain: −2 less 6 is −8. Three quarters of it happened in clinics that were not treated, so their rise is what the design stands on.

--- v3
A student reports: "Treated villages went from 12 to 20 and the others from 10 to 15, so the difference in differences is 20 − 15 = 5." What is wrong?

- [ ] The answer is 8, the change in the treated villages. :: That keeps the 5 that the others gained without any programme.
- [x] The old gap of 2 must come off, which leaves 3. :: The 5 is the gap after the programme, and 2 of it was there before.
- [ ] The numbers should be averaged over both periods before they are compared. :: Averaging over periods removes the very change you need.
- [ ] Nothing is wrong. :: The villages already differed by 2 before anything happened.
hint: How far apart were they before?
explain: Change less change is the same number as gap less gap: 8 − 5 = 5 − 2 = 3.

=== skill | did.did-regression | DiD regression
practice: Fit the regression with both dummies and their product, and check the coefficient of the product against the four averages.
diagnostic: which group and which period are coded 0, and whether the four averages give the coefficient back
risk: the coefficient of the wrong dummy, printed as the effect of the law

--- v1
You have the sales of 300 shops, each seen once before a new road and once after. The road passes 120 of them. Which regression gives the difference in differences most directly?

- [x] The change in sales, on a dummy for lying on the road :: The slope on a dummy is the difference of two means, here of two mean changes.
- [ ] Sales after the road, on a dummy for lying on the road :: This compares levels and keeps the old gap between the two kinds of shop.
- [ ] Sales on a dummy for "after", for the 120 shops only :: That is before and after. What the other 180 gained is missing.
- [ ] Sales on both dummies, without their product :: This forces both groups to gain the same. The effect has no coefficient of its own.
hint: Which one uses all four averages and subtracts twice?
explain: Taking changes removes each shop's level. Comparing the two groups of changes removes what all shops gained. The standard error then counts 300 shops and not 600 rows.

--- v2
A regression has a dummy for every unit, a dummy for "after", and the product of "treated" and "after". The output shows no coefficient for "treated" itself. What is missing?

- [ ] The main effect of "treated", so the estimate is biased :: It is in the regression already, split among the units.
- [ ] The effect itself, which must be read from "after" :: That coefficient is what the untreated units gained.
- [ ] A second constant, which must be added by hand :: The software would drop it again, because the unit dummies repeat it.
- [x] Nothing, because the unit dummies hold each group's level :: The dummies of all treated units add up to the dummy "treated".
hint: Add up the dummies of all treated units.
explain: What repeats other regressors is dropped, and nothing is lost. The product keeps its meaning: what the treated gained beyond the others.

--- v3
A report on a training scheme prints: treated −6.0, after 1.0, treated × after 2.5, all significant. It concludes: "Treated people earn 6.0 less, so the scheme did harm." What is wrong?

- [ ] The first and the last must be added, which gives −3.5. :: That is the gap after the scheme, with the old gap still in it.
- [x] The −6.0 is the gap before the scheme began. :: Before the scheme the product is zero, so the first coefficient stands alone. The scheme's effect is 2.5.
- [ ] The harm is 7.0, because "after" counts as well. :: The 1.0 is what the untreated gained. It has no part in a gap.
- [ ] Nothing: the sign is negative and significant. :: Significant it is, and about a time when nobody had been trained.
hint: In which period is the product zero for everybody?
explain: Weak earners were sent to the scheme. The regression puts that old gap into the coefficient on "treated", so that it cannot be mistaken for the effect. The report made the mistake anyway.

=== skill | did.parallel-trends | Parallel-trends assessment
practice: Write down who decided, when, and what they had just seen, and argue from there why the others' change may be borrowed.
diagnostic: the path of the gap before the treatment, its last point above all, and the starting level of both groups
risk: a recovery from a bad year, or a choice of scale, counted as the effect

--- v1
After the worst quarter in years, a firm sends its ten weakest sales teams to a coach. You compare them with the other teams. Which period do you measure from?

- [x] The average of several quarters before the bad one :: It shows the usual level of the ten teams, not the bad luck of one quarter.
- [ ] The quarter just before the coaching, as the most recent :: The ten teams were chosen for being low in exactly that quarter.
- [ ] The first quarter with the coach :: It already holds whatever the coach did.
- [ ] The quarter that gives the smallest standard error :: The trouble is where the base lies, not how precisely it is known.
hint: Why these ten teams, and why now?
explain: Most of a bad quarter passes without a coach. Measured from it, the recovery looks like an effect. If part of the slump is still there later, the older base counts it against the coach, so show both.

--- v2
Two surveys, one before a reform and one after. Group A goes from 40 to 46, group B from 10 to 13. The difference in differences is +3. What do you look at first?

- [ ] Whether the levels before the reform are equal, as the method demands :: It makes no such demand. Unequal levels only make the scale matter.
- [x] The same table in per cent :: A rose by 15 per cent and B by 30. The sign turns, so the scale needs a reason.
- [ ] The share of variance that the regression explains :: Two groups in two periods say nothing about parallel trends, however good the fit.
- [ ] The level of group B after the reform :: Its change is what is borrowed. The level alone tells nothing.
hint: The groups start at very different heights.
explain: From 40 and 10, "the same change" can mean the same amount or the same per cent, and here they disagree. Without earlier surveys the data cannot say which one would have held.

--- v3
"For five years before the law the two groups had the same average. So parallel trends are verified." What is wrong?

- [ ] The groups should have had different averages. :: They may differ, but they need not.
- [ ] Five years are too few. Ten would verify it. :: No number of past years can. More of them make the argument stronger, not complete.
- [ ] Nothing: an equal past is what the term means. :: The term is about changes after the law, in a world without it.
- [x] The claim is about years that never happened. :: Five past years test the past. Without the law, A's later path would have been its own, and nobody saw it.
hint: In which years must the trends be parallel?
explain: An equal past speaks against old growth and against a bad year. It is silent about anything that began together with the law.

=== skill | did.event-study | Event-study dynamics
practice: Name the base year, draw the usual interval and the band for the whole path, and read the slope of the early years.
diagnostic: the slope before the law and the last point before it, and not the number of dots on one side
risk: a low base year read as a pre-trend, or a quiet past read as proof

--- v1
A hospital reform is announced in June 2015 and begins in January 2016. Hospitals change their staff as soon as they hear of it. You have quarterly data. Which quarter is the base?

- [x] The first quarter of 2015 :: It is the last full quarter in which nobody could react.
- [ ] The last quarter of 2015, as is usual :: Hospitals had been changing for half a year. The base would hold part of the effect.
- [ ] The first quarter of 2016 :: The reform is in force, so its first effect would be set to zero.
- [ ] The average of all quarters in the data :: It contains the effect that you want to measure.
hint: When could the first hospital have reacted?
explain: The clock of a law starts with the news of it. Measured from the first quarter of 2015, the reaction to the announcement appears as part of the effect, where it belongs.

--- v2
An event study measures from five years before a law. The later dots before the law are 0.1, 0.0, 0.1 and, in the last year, −0.9. After the law they are 0.0, 0.1 and 0.1. What do you read?

- [ ] An effect of about 1.0, which begins with the law :: So it would seem if the bad year were the base.
- [ ] A downward trend in the years before the law :: One low point is not a trend. The three before it are level.
- [x] One bad year and a return to the old level :: The years after the law stand where the years before the bad one stood. There is no sign of an effect.
- [ ] A harm of 0.9, which the law repaired :: It may have passed by itself. The picture cannot credit the law with that.
hint: Compare the dots after the law with the dots before the bad year.
explain: The usual base, the last year before the law, would have lifted every other dot by 0.9. The same data would then show a pre-trend and a large effect at once.

--- v3
"None of our six leads is significant, so there is no pre-trend." What is wrong?

- [ ] Leads should be significant if the design is sound. :: Before the law nothing should happen, so quiet leads are welcome.
- [x] A harmful drift may lie inside the intervals as well as zero does. :: Say how large a drift the leads leave open, and what it adds to the effect.
- [ ] Six leads are too many for one law. One is enough. :: More early years tell more about a slope, not less.
- [ ] Nothing: this is what leads are for. :: They can raise an alarm. Silence means as much as the test was able to hear.
hint: How large a drift would these six dots have missed?
explain: A test that finds nothing is only as good as its power. With wide intervals a drift can pass unseen and still add up to a whole effect in the years after the law.

=== skill | did.staggered-adoption | Staggered treatment timing
practice: Draw the adoption calendar first, and choose for every wave the units that are still untreated in the whole window.
diagnostic: how many units adopt at each date, how many never do, and whether the effect is still growing when the next wave starts
risk: units that already have the treatment, used as a picture of life without it

--- v1
Five regions open a job centre in 2012, eight in 2016, seven never. You want the effect in 2012's regions four years on, in 2016. Which regions do you compare them with?

- [ ] All fifteen others, to use every row :: In 2016 eight of them have their own job centre, so their change contains an effect.
- [ ] The eight that opened in 2016, as the most similar :: Until 2015 they would serve. In 2016 they are treated themselves.
- [x] The seven that never opened one :: They are untreated from 2011 to 2016, the whole window of this comparison.
- [ ] No region: with several dates the effect cannot be measured :: It can, one wave at a time, against regions that stay untreated in the window.
hint: Who is untreated in both 2011 and 2016?
explain: For the effect in 2013, 2014 or 2015 the eight later regions could help as well. For 2016 they cannot.

--- v2
A paper with six adoption dates between 2000 and 2010 reports one two-way fixed effects coefficient, and says that every unit had adopted by 2010. What do you look at first?

- [ ] Whether the standard error is clustered by the treated unit :: It should be, but a good standard error around a mixed-up average does not repair it.
- [ ] Whether the two sets of dummies give a high R² :: They nearly always do. It says nothing about controls.
- [ ] Whether the coefficient is positive :: The sign is what the calendar may have turned around.
- [x] Which comparisons remain once the last units have adopted :: From then on every control is an already treated unit.
hint: Who is untreated in 2011?
explain: With no units left untreated, the late years contribute only comparisons with treated controls.

--- v3
"All our units are eventually treated, so there is no selection problem and the two-way regression is the natural choice." What is wrong?

- [x] When everybody adopts, much of the regression rests on controls already treated. :: The absence of never-treated units makes the calendar problem worse, not better.
- [ ] There must be a selection problem, since dates are never random. :: Possibly, but it is not what makes the regression go wrong here.
- [ ] The regression needs a trend for each unit first. :: Trends would absorb part of a growing effect and hide the matter.
- [ ] Nothing: everyone being treated makes the units comparable. :: They may be alike as units, and still be at different stages of the same treatment.
hint: Name a control for the last years of the sample.
explain: Selection and timing are two different questions. Similar units at different stages of a growing effect still give a wrong average.

=== skill | did.did-inference | DiD inference
practice: Reduce the data to one change a place, and count the places that got the law before you read any standard error.
diagnostic: the number of treated places, and the plain t on one number a place beside the clustered one
risk: a tiny standard error that knows the comparison group well and the treated place not at all
after: did.did-regression

--- v1
One of 30 districts brings in a curfew. You have 50,000 people in every district, before and after. What do you show beside the estimate?

- [ ] A standard error over the 3 million answers in the survey :: The curfew was given out once, not 3 million times.
- [ ] A standard error clustered by district, the usual unit :: With one treated district it finds no noise on that side at all.
- [x] The "effects" of the other 29 districts, each given the curfew in turn :: They show how far a district strays in these years without any curfew.
- [ ] A standard error clustered by household :: Families share habits, but the large shocks here are those of a whole district.
hint: Who can tell you how much a district moves in an ordinary year?
explain: If the district with the curfew leads the 30, the p-value is 1/30. It cannot be smaller, however many people were asked.

--- v2
Three of 48 states pass a law. The estimate is 4.0. Clustered by state its standard error is 0.9. The plain t test on one change a state gives 2.1. Which error do you believe?

- [ ] The 0.9: clustering by state is the usual rule :: The rule leans on many clusters on *both* sides. Here one side has three.
- [x] The 2.1, because it learns from all 48 states :: Clustering has three numbers for the treated side, and they happen to lie close together.
- [ ] The average of the two, which is 1.5 :: Halfway between a sound number and an unsound one is not sound.
- [ ] Neither: three states can teach nothing about the law :: The other 45 teach how much states move. That helps, if the three are like them.
hint: From how many numbers does each method learn the noise of the treated side?
explain: With three treated places the clustered formula finds two thirds of their variance on average, and in an unlucky draw far less. The plain t pools all states, at the price of assuming that they are equally restless.

--- v3
"We will ask 10,000 people in every state instead of 1,000. So the standard error of the law's effect will fall to about a third." What is wrong?

- [ ] It will fall to a tenth, not to a third. :: Even the personal part falls with the square root.
- [ ] It will not fall at all: only states count. :: The part that comes from people does fall. It may be small already.
- [ ] Nothing: the square root of ten is about three. :: That is right for the average of one state in one year, and for nothing more.
- [x] Only the noise between people falls. Shocks to whole states stay. :: Everybody in a state shares them, so more people do not average them out.
hint: What would the error be with everybody in the state asked?
explain: Even a full census would leave the storms, strikes and new factories of each state. Only more states with the law can average those out.

=== skill | did.forbidden-comparisons | Two-by-twos inside the regression
practice: Decompose the two-way coefficient into its two-by-two comparisons, and report the total weight that falls on already treated controls.
diagnostic: the weight of each comparison, units times units times the two windows, beside its own difference in differences
risk: a coefficient whose sign is set by the growth of the early adopters' effect
after: did.staggered-adoption

--- v1
Your two-way estimate is 0.2, much smaller than theory suggests, with adoption spread over fifteen years. What do you do before you write "little effect"?

- [ ] Add more years of data at the end :: More years after the last adoption give more weight to treated controls.
- [ ] Drop the units that never adopt, to have a more alike sample :: They are the cleanest controls you have.
- [x] Split it into its two-by-two comparisons and read each one :: If the clean ones are large and those with treated controls negative, the smallness is made by the average.
- [ ] Report the largest of the comparisons instead :: Choosing by size is a search for a result. Choose by whether the control is untreated.
hint: Which parts could be large and cancel?
explain: The coefficient is an average. Look at the numbers that went into it before you believe their mean.

--- v2
A coefficient of −0.1 splits into three rows. What do they tell you?

| Comparison | Weight | Estimate |
|---|---|---|
| Treated against never treated | 0.3 | 1.4 |
| Early against not yet treated | 0.2 | 1.0 |
| Late against already treated | 0.5 | −1.44 |

- [ ] The treatment helps early adopters and harms late ones. :: Late adopters are in the first row too, against clean controls, and nothing negative shows there.
- [ ] The three estimates conflict, so the design has failed. :: Two of them agree. The third answers another question.
- [ ] The weights are wrong: they should all be equal. :: They follow from group sizes and windows. Equal weights would be as arbitrary.
- [x] The minus comes from treated controls. :: The two clean rows agree on a gain. The third measures the late effect less the growth of the early one.
hint: Which row uses a control that has the treatment?
explain: 0.3 × 1.4 + 0.2 × 1.0 − 0.5 × 1.44 = −0.1. The first two rows say what the third cannot.

--- v3
"Late adopters against early adopters is a natural comparison, since both groups chose to adopt and so resemble each other." What is wrong?

- [ ] The two groups cannot resemble each other, because they chose different dates. :: They may be very alike. The trouble is what stage they are at.
- [x] The early group's own effect is still moving, and that movement is subtracted. :: Resemblance does not help. It is right only if the early effect has settled.
- [ ] It should be early against late, in the same years. :: After the second date both are treated, whichever is called the control.
- [ ] Nothing, once unit fixed effects are in. :: Unit effects remove levels. The early group's growth is a change.
hint: What is the control group doing in those years?
explain: The comparison returns the late effect less the growth of the early effect. Similar people do not help if they are half-way through the same treatment.

=== skill | did.twfe-weights | Weights of two-way fixed effects
practice: Compute the weight of every treated cell from the calendar alone, before any outcome is used.
diagnostic: the treated share of the unit's periods plus the treated share of the period's units, against one plus the overall treated share
risk: calling a coefficient "the average effect" when large effects enter it with a minus
after: did.forbidden-comparisons

--- v1
You plan a study of a school reform with a staggered start, and the outcomes arrive next year. What can you learn about the two-way regression today?

- [x] Which school-years would count with a minus :: The weight is a function of the calendar alone.
- [ ] Nothing: the weights depend on the results :: They depend on who is treated when, and that is known already.
- [ ] Whether the reform works :: That needs outcomes.
- [ ] Whether trends will be parallel in the years to come :: That is a claim about outcomes without the reform, which the calendar cannot settle.
hint: Write down what the weight is made of.
explain: One minus the unit's treated share, minus the period's treated share, plus the overall share. All three are in the calendar.

--- v2
In a panel, 30 % of all cells are treated. County 7 is treated in 80 % of its years. In 2019, 60 % of counties are treated. How does county 7's gain in 2019 enter the two-way coefficient?

- [x] With a negative weight :: 0.8 + 0.6 is 1.4, which is more than 1 + 0.3.
- [ ] With a small positive weight :: It would need the two shares to stay below 1.3 together.
- [ ] With the largest weight, since it is treated longest :: Long treatment lowers the weight.
- [ ] Not at all :: Only untreated cells have no effect to weigh.
hint: Compare 0.8 + 0.6 with 1 + 0.3.
explain: The weight is proportional to 1 − 0.8 − 0.6 + 0.3 = −0.1. The larger the gain there, the lower the coefficient.

--- v3
"A third of our weights are negative, so the published coefficient must be wrong." What is wrong with that sentence?

- [ ] A third is too few to matter in an average. :: There is no safe share. What matters is which effects carry the minus.
- [x] Negative weights do no harm if all effects are equal. :: Any weights that add up to one then return the common effect. The harm needs effects that differ, and that move with the weights.
- [ ] Least squares cannot give a treated cell a negative weight. :: It can, and here it does.
- [ ] Nothing: negative weights always bias the estimate. :: They open the door to bias. Effects that change over time walk through it.
hint: What if every effect were exactly 2?
explain: Negative weights are a warning about the design. Whether they did harm depends on how effects differ, and a clean estimator shows it.

=== skill | did.group-time-effects | Group-time effects
practice: Estimate one wave in one period against units untreated in both ends of the window, and choose the average before you see the cells.
diagnostic: the number of clean controls behind each cell, and the number of waves behind each point of the averaged path
risk: a path that jumps because a wave has left the average
after: did.forbidden-comparisons

--- v1
Four waves of cities adopt a congestion charge in 2003, 2006, 2009 and 2012, and sixty cities never do. You want the effect in the third year of a charge. How do you get it?

- [ ] Regress on city and year dummies and one dummy for the charge :: One coefficient mixes all ages of the charge and uses charged cities as controls.
- [ ] Use the 2003 wave alone, the one that is watched longest :: It answers for 2003's cities only, and throws away three waves that reach the same age.
- [ ] Compare all charged with all uncharged cities in 2015 :: That compares levels, and the four waves are at different ages by then.
- [x] Compare each wave's change up to its third year with cities still uncharged :: Each comparison is clean. Then average the four, with weights that are yours.
hint: One wave, one age, one clean control group, four times.
explain: Every wave reaches its third year at a different date. Measure each one at its own date, from its own last year before, then average over the waves.

--- v2
An event-study path built from clean cells rises from 1 to 3 over six years. In year seven it drops to 1.5. The note says: "waves in years 0 to 6: five; from year 7 on: two." What do you check first?

- [x] Whether the two remaining waves were lower all along :: If so, the drop is a change of company and not a change of effect.
- [ ] Whether the treatment was withdrawn from many units in year seven :: Possible, but the note offers a simpler reason that must be ruled out first.
- [ ] Whether the standard errors are clustered :: They matter for how sure you are, not for why the average moved.
- [ ] Whether a longer sample would smooth the path :: Smoothing would hide the change in who is averaged.
hint: Who is in the average in year six, and who in year seven?
explain: Three waves leave after year six. Draw the path for the same two waves in all years, and the drop may vanish.

--- v3
"For the effect on the 2010 wave in 2014 we use all units not treated in 2010 as controls." What is wrong?

- [ ] Controls must be units that never adopt at any time. :: Units that adopt after 2014 are fine for this window.
- [ ] The base should be 2010, the year of adoption. :: By 2010 the wave is treated already. The base is 2009.
- [x] Some of them adopt by 2014. :: Those that adopt in 2011 to 2014 carry an effect in 2014. A control must be untreated in 2009 and in 2014.
- [ ] Nothing: they were untreated when the wave started. :: They must stay untreated until the outcome is measured.
hint: Look at both ends of the window.
explain: The window runs from 2009 to 2014. A unit that adopts inside it brings its own effect into the control group's change.

=== skill | did.imputation | Imputing the missing outcome
practice: Fit unit and period effects on untreated cells only, predict the treated cells, and average the differences.
diagnostic: how strongly the residuals of the untreated cells remember the year before
risk: a small standard error bought with parallel trends in years long past
after: did.group-time-effects

--- v1
You want to fill in the untreated outcomes by unit and year effects. On which cells do you fit them?

- [x] On every cell that is not yet or never treated :: They show the outcome without treatment, which is what you want to predict.
- [ ] On all cells, treated and untreated, to use all the data :: Then the gains of treated cells push the year effects up, and part of the effect disappears into them.
- [ ] On the cells of never-treated units only :: They cannot tell you the unit effects of the treated.
- [ ] On each unit's last year before its treatment only :: One year cannot separate the unit effects from the noise of that year.
hint: Which cells show the outcome you are trying to predict?
explain: Everything untreated carries news about the missing column. Everything treated carries the effect, and must stay out.

--- v2
Two clean estimates of one effect: 2.0 (0.5) measured from the last year before, 3.4 (0.3) by imputation over fifteen earlier years. What do you look at?

- [ ] The standard errors, and keep the estimate with the smaller one :: The more precise number may be precise about the wrong thing.
- [ ] Whether the sample is large enough for either :: Both are measured well enough to disagree.
- [x] Whether the groups were still parallel in the early years :: Imputation leans on all fifteen, the other estimate on one.
- [ ] Their average, 2.7, as a fair compromise :: An average of a sound and an unsound base has no meaning of its own.
hint: The two differ in one thing only: what "before" means.
explain: If the groups drifted apart in the distant past, the long base carries that drift into every effect. Plot the gap for all fifteen years.

--- v3
"We prefer imputation because Borusyak, Jaravel and Spiess prove that it is efficient. Our monthly prices have an autocorrelation of 0.95." What is wrong?

- [ ] Efficiency holds only for designs with a single adoption date. :: It is proved for staggered designs, with effects left free.
- [ ] Imputation is biased when prices are autocorrelated. :: It stays unbiased if trends are parallel. It loses precision, not its aim.
- [ ] Nothing: a theorem holds for all data. :: It holds for data that meet its assumptions.
- [x] The proof needs uncorrelated errors. :: These remember 95 % of the month before. With shocks that last, the recent past is the better base.
hint: Which assumption about the errors does the theorem need?
explain: An average of old months is a stale picture of a price that wanders. Name the assumption, check it, and show the estimate with the recent base as well.

=== skill | did.sensitivity-bounds | How much violation a result survives
practice: Report the result under trends that part up to M times as sharply after the law as in the worst year before, and name the M at which it breaks.
diagnostic: the largest step of the gap from one year to the next before the treatment, beside the estimated effect
risk: a yes-or-no test on the past, read as a licence for the future
after: did.parallel-trends, did.event-study

--- v1
Your effect is 0.8 with an interval from 0.5 to 1.1. A referee says that the trends might not be parallel. What is the best answer?

- [ ] The leads are insignificant, so there is nothing to discuss. :: Insignificant leads may hide a drift that matters. The referee knows that.
- [ ] Add a linear trend for each state and report that the effect stays. :: This assumes that the drift is a straight line and goes on as one. It swaps one untested assumption for another.
- [x] Show the interval for growing violations, and say at which size it reaches zero. :: That turns the objection into a number both of you can discuss.
- [ ] Shorten the period before the law, so that fewer leads can look bad. :: Hiding the past takes away the only evidence about violations.
hint: What would change your mind, and by how much?
explain: No data can prove parallel trends. They can show how large a violation your conclusion bears.

--- v2
Breakdown values of two studies: A breaks at M = 0.3, B at M = 2.4. Both report p = 0.01. What do these figures say?

- [ ] B's effect is eight times as large as A's. :: M is not the size of the effect. It compares the effect with the unrest before the law.
- [x] B bears far larger violations of parallel trends than A. :: A is undone by a third of its own worst step before the law, B only by more than twice its worst. The p-values are equal, and the results are not equally safe.
- [ ] A's trends were not parallel, and B's trends were. :: Neither figure says what the trends did. They say what the results can bear.
- [ ] The two are equally convincing: p is the same for both. :: p is about sampling noise, with parallel trends taken for granted.
hint: In what unit is M measured?
explain: M counts multiples of the largest step seen before the law. A result that breaks at 0.3 lives on the assumption alone.

--- v3
"The largest lead is 0.6 and our effect is 1.8, so the result survives violations up to three times as large as in the past." What is wrong?

- [ ] The effect should be divided by the average lead, not the largest. :: The bound uses the worst case, and it uses steps.
- [ ] Nothing that happened in the past bears on the effect. :: It does, if you are willing to say that the law's year was not too different.
- [ ] Three times is too small a number to be reassuring. :: The number itself was computed from the wrong thing.
- [x] It divides by a lead, not by a step. :: The past is measured by its steps from year to year. A gap can wander 0.6 in six small steps, or in one large one.
hint: What could happen within a single year?
explain: The first year's effect can be spoiled by what one year can do. Look at changes between neighbouring years, and add sampling noise.

=== skill | did.doubly-robust-did | Parallel trends given the past
practice: Compare changes among units with similar traits fixed before the treatment, using a model of the untreated change and a model of who is treated.
diagnostic: the traits that predict untreated changes, and their overlap between treated and untreated units
risk: a control that the treatment itself has moved
after: did.parallel-trends

--- v1
Rich districts adopt a new curriculum first, and scores in rich districts have been rising faster everywhere. How do you compare?

- [ ] Compare all adopters with all others: income does not change :: Its level does not change, but it goes with a different trend.
- [x] Compare the change of each adopter with that of districts of similar income :: Then the borrowed change comes from places that were on the same road.
- [ ] Match each adopter with a district of the same score last year :: Matching on the outcome's level pairs good years with bad ones, and both return to normal.
- [ ] Control for income measured after the reform :: Income in later years may itself respond to the reform.
hint: Among whom are the trends parallel?
explain: Trends are parallel among districts with the same income, not on average. So make the comparison there, with income fixed before the reform.

--- v2
A doubly robust estimate gives 1.5. The version with a poor outcome model and the same weights gives 1.5. The version with a poor model of who is treated, and a straight line for the outcome, gives 1.8. What does the pattern suggest?

- [x] The model of who is treated is the sound one. :: With good weights the outcome model does not matter. Without them it does, and the straight line fails.
- [ ] The model of the outcome is the sound one, not the weights. :: If it were, poor weights would do no harm.
- [ ] Both models are wrong, and the first two agree by chance. :: Possible, but one sound model explains the pattern without luck.
- [ ] The three estimates cannot be compared. :: They aim at the same effect with different parts replaced.
hint: Which part can you spoil without moving the answer?
explain: Double robustness means that one good part carries the other. Replacing one part at a time shows which one is doing the work.

--- v3
"Our estimator is doubly robust, so we need not worry about parallel trends." What is wrong?

- [x] It still assumes parallel trends. :: It asks for them among similar units. It protects against one wrong model, and both halves of its proof take conditional parallel trends for granted.
- [ ] Doubly robust means that at least two models must be right. :: One of the two is enough. That is its point.
- [ ] It protects only in large samples. :: That is true of most methods, and it is not what the sentence gets wrong.
- [ ] Nothing: robust means that assumptions are not needed. :: It is robust to a wrong model of the traits you have, not to traits you lack.
hint: What do both parts take for granted?
explain: A trait nobody measured, which drives both adoption and trends, breaks both chances at once.

=== skill | did.triple-differences | A third difference
practice: Subtract the difference in differences of units that the treatment cannot touch, and argue that everything else touched both kinds alike.
diagnostic: the difference in differences of the untouched kind, which shows the shock you are trying to remove
risk: a placebo group with a shock of its own
after: did.doubly-robust-did

--- v1
A state raises the pension age for women only. That year a recession hits the state harder than its neighbours. How do you separate the two?

- [ ] Compare women in this state with women in neighbouring states, before and after :: The recession and the reform sit in the same difference.
- [ ] Compare women with men in this state, before and after :: Men's and women's work may change at different speeds, with or without the reform.
- [ ] Wait until the recession is over :: By then other things will have changed, and the first years are lost.
- [x] Subtract men's difference in differences from the one for women :: Men of that age met the recession and not the reform.
hint: Who lived through the recession, but not through the reform?
explain: If the recession hit men and women of that age alike, men's difference in differences measures it, and subtracting it leaves the reform.

--- v2
Shops: difference in differences 3.0 (0.4). Petrol stations, which the law cannot touch: 2.6 (0.9). What do you report?

- [ ] 3.0, which has the smaller standard error :: It is precise, and the stations say that most of it was not the law.
- [x] 0.4, with a standard error of about 1.0, and the 2.6 beside it :: The third difference is small and uncertain, and the reader must see why.
- [ ] 2.8, the average of the two :: Averaging an effect with a placebo answers nothing.
- [ ] That the stations are useless, because their standard error is large :: Their estimate is the best evidence there is of what else happened.
hint: Subtract the estimates, and add the variances.
explain: 3.0 − 2.6 = 0.4, and the error is the square root of 0.16 + 0.81, about 0.98. Something else moved this region, and the data can hardly tell it from the law.

--- v3
"Our third difference needs no parallel trends, because three differences remove everything." What is wrong?

- [ ] It needs parallel trends for each kind of unit separately. :: That is more than it needs. Equal violations are enough.
- [ ] It removes the shocks to a region, but not its level. :: Levels went with the first difference.
- [x] It needs the same violation for both kinds of unit. :: That is a parallel trends assumption too, one level up.
- [ ] Nothing: whatever is common is gone. :: Only what is common to both kinds is gone. A shock to one kind stays.
hint: What if the motorway brings more cars to petrol stations than to shops?
explain: Every difference removes something shared and assumes that it was shared. The third is no exception.

=== skill | did.treatment-dose | Treatments with a dose
practice: Print the effect of every dose on the units that took it, against units with none, before you fit any slope.
diagnostic: who chose which dose and why, and whether any units took none
risk: a difference between two kinds of units, read as the effect of more treatment
after: did.group-time-effects

--- v1
Schools chose 0, 2 or 6 extra hours of maths a week. You have test scores from before and after. What do you print first?

- [ ] The slope of the gain on the number of hours :: It joins schools that chose differently, and may lie outside all their true slopes.
- [x] The gain at each dose, against schools with none :: Each is the effect on the schools that chose those hours, if trends are parallel.
- [ ] The gain at 6 hours against the schools with 2 :: This holds the extra hours, and also how the two kinds of school differ.
- [ ] The gain of the schools with 6 hours, before and after :: What all schools gained in that year is still in it.
hint: Which comparison needs nothing beyond parallel trends?
explain: Against the schools with none, each dose is an ordinary difference in differences. Steps between two doses need a reason why the schools would have answered alike.

--- v2
Clinics choose how many nurses to hire. Set against clinics that hire none, one more nurse cuts waiting by 2 days and three more cut it by 3. Clinics with the longest queues hired three. What does the step from −2 to −3 hold?

- [ ] The work of two more nurses, if trends are parallel :: Parallel trends describe clinics without new nurses, not how each would use them.
- [ ] What the first nurse does at clinics that hired three :: That number would settle the matter, and nobody sees it.
- [ ] A fall in the use of each further nurse, and nothing else :: It may be that. Or the clinics with long queues are harder to help.
- [x] The work of two more nurses, and the difference between two kinds of clinic :: Clinics with long queues may gain more, or less, from the very first nurse.
hint: Would the first nurse have done the same at both kinds of clinic?
explain: The step mixes two things that the data cannot part. One is the effect of more nurses. The other is that the choice of three was made by clinics of another kind.

--- v3
"Trends are parallel for all dose groups. So the slope of our two-way regression is the effect of one more unit." What is wrong?

- [x] Parallel trends do not say who gains more from it. :: They say what happens without the treatment. The slope also needs all groups to answer the same dose alike.
- [ ] The slope must be multiplied by the average dose before it is read. :: That changes the unit of the answer and not its meaning.
- [ ] Trends cannot be parallel for more than two groups. :: They can. It is a claim about each group against the units with none.
- [ ] Nothing: with parallel trends the regression is right. :: It is right for one dose against none. With several doses it compares the groups as well.
hint: In which world must the trends be parallel?
explain: The assumption is about a world without the treatment. A slope compares worlds with different amounts of it, and the units in them chose their amounts.
