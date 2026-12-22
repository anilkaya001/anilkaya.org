=== skill | ols.least-squares-geometry | Least-squares geometry
practice: Fit the line with and without the point that stands farthest out in x, and compare the two slopes.
diagnostic: the weight of each observation in the slope, and the point with the largest one
risk: a slope that rests on one observation, reported as the habit of all

--- v1
You regress the price of 120 houses on their floor area. One house has 900 square metres, the others at most 250. The slope is 1,900 euros a square metre. What do you do first?

- [ ] Delete the large house, because it is an outlier. :: Standing far out is not a mistake. Look first, and say what you did.
- [ ] Look at its residual, and keep it if the line passes close by. :: A house that pulls hard often has a small residual, because the line has come to meet it.
- [ ] Leave it all as it is: one house in 120 hardly counts. :: Houses do not count equally. This one may hold half of the slope.
- [x] Fit the line again without it. :: Compare the two slopes. Its weight grows with its distance from the average area.
hint: How does the weight of a house depend on its area?
explain: The weight is the distance from the average area over the sum of all squared distances. Print both slopes and say for which houses you speak.

--- v2
After a fit the package reports: residuals add up to 0.000, their correlation with x is 0.000, the slope is 2.4. What do the two zeros tell you?

- [ ] That x is unrelated to everything left out of the model. :: The residuals were made to be unrelated to x. What was left out was not.
- [x] Nothing, for every least-squares line has both. :: They are the two conditions that single out the line.
- [ ] That the relation is a straight line. :: A straight line through a curved cloud has the same two zeros.
- [ ] That the slope has no error. :: The zeros appear in every sample, and the slope still changes from one to the next.
hint: For which clouds are the two numbers zero?
explain: The zeros hold by construction. No sum of residuals and no correlation of residuals with x can speak for a model.

--- v3
"The line fits every firm well. The largest firm even has one of the smallest residuals, so it cannot be a problem." What is wrong?

- [x] A point far out draws the line to itself. :: That is why its miss looks small. Leave it out, fit again, and measure the miss from that line.
- [ ] Small residuals mean that the line is wrong for all other firms. :: Small residuals are fine. They are no proof that one firm does not decide the slope.
- [ ] Large firms must always be left out. :: They may be the most informative ones. The reader has to know how much rests on them.
- [ ] Nothing: a small residual shows that the firm has no influence. :: It is the other way round. Influence can make the residual small.
hint: Where would the line go without that firm?
explain: Influence shows when a point leaves, not in its residual. The richest of Engel's families misses the line by 726 francs, and by 974 when the line has not seen it.

=== skill | ols.coefficient-interpretation | Coefficient interpretation
practice: Read a slope as a comparison of two groups, in the units of x and y, and name what is held fixed.
diagnostic: the units, the range of x in the data, and the comparison being made
risk: a comparison of families read as what would happen to one of them

--- v1
Pay in euros an hour is regressed on years of school. The slope is 1.80. Which sentence do you print?

- [ ] "One more year of school raises a person's pay by 1.80 euros an hour." :: The line compared people. It did not send anybody to school for a year.
- [ ] "Pay rises by 1.80 % with each year of school." :: Pay was measured in euros and not in logarithms.
- [x] "On average an extra year goes with 1.80 euros more an hour." :: Two groups, their averages, and the units of both variables.
- [ ] "Whoever has one more year of school earns 1.80 euros an hour more." :: Single people stray far from the line.
hint: What did the line compare?
explain: A slope is a difference between the averages of two groups. It becomes an effect only with an argument about why the groups are alike otherwise.

--- v2
People with 8 to 20 years of school were asked. The line is: pay = 2.10 + 1.80 times years. What is the 2.10?

- [ ] The pay of a person who never went to school. :: Nobody in the data has fewer than 8 years, so nobody has shown it.
- [ ] The lowest pay in the data. :: The line at 8 years stands at 16.50 euros.
- [ ] The pay that everybody gets besides the pay for school. :: That reads a cause into the place where a line crosses an axis.
- [x] The point the line reaches when it is extended to zero years. :: It places the line, and it describes nobody.
hint: How many people with zero years are in the data?
explain: An intercept far outside the data serves the line and not the reader. Report the line at a value of x that exists.

--- v3
Prices in thousand euros on area give a slope of 2.3. The report says: "So a flat of 100 square metres costs 230,000 euros." What is wrong?

- [x] It leaves out the intercept. :: The slope belongs to the extra square metre. The price at 100 is the intercept plus 230.
- [ ] Prices should have been put in logarithms. :: That may fit better. It is not the mistake in this sentence.
- [ ] A line cannot say anything about prices. :: It gives the average price of flats of a given size.
- [ ] The sentence is right: 100 times 2.3 is 230. :: That would hold for a line through zero.
hint: Which line passes through zero?
explain: A slope compares two sizes. For a level you need the whole line, and a mark that it is an average.

=== skill | ols.matrix-estimator | The matrix OLS estimator
practice: Solve with a method that works on X itself, and compare R² with what as many columns of noise would reach.
diagnostic: the rank of X, the free directions n − k, and the largest leverage
risk: a perfect fit or a coefficient that comes from the shape of the matrix and not from the data

--- v1
A colleague explains 24 quarters of sales with 20 indicators and a constant. R² is 0.95. What do you tell them first?

- [ ] The indicators explain sales almost completely. :: With so many columns for so few quarters, almost anything would.
- [x] Twenty columns of random numbers would reach about 0.87. :: The average for noise is p/(n − 1), here 20/23.
- [ ] Drop the weakest ones until adjusted R² stops rising. :: Picking among many columns finds the lucky ones, and the charge no longer covers it.
- [ ] Add three more, and the fit will be perfect. :: It will, whatever the three are. That is the trouble.
hint: What does R² reach when the columns are noise?
explain: The benchmark for an R² is not zero but p/(n − 1). An R² of 0.95 against 0.87 says little about twenty indicators.

--- v2
You regress sales on a constant and four columns, one for each season. The package prints five coefficients and warns that the smallest eigenvalue is close to zero. What do you look at?

- [ ] The standard errors, to see which season matters. :: They rest on the same inverse, which does not exist here.
- [ ] Whether more years of data would help. :: The seasons add up to the constant in every sample.
- [ ] Whether single quarters are outliers. :: No outlier can cause this, and none can cure it.
- [x] Which columns add up to another one. :: The four seasons add up to the constant in every row.
hint: What is the sum of the four columns in any row?
explain: One column is a combination of the others, so the coefficients are not unique. Leave one season out and read the others as differences from it.

--- v3
"We used the textbook formula with `np.linalg.inv`, so our digits are exact." What is wrong?

- [ ] The formula is an approximation. :: In exact arithmetic it is exact.
- [ ] The inverse exists only for small matrices. :: Size is not the problem.
- [x] With nearly equal columns, forming $X'X$ squares the trouble. :: It takes twice as many digits to tell the columns apart. A method that works on X does without.
- [ ] Nothing: a computer follows the formula. :: It follows it with sixteen digits, and this path wastes them.
hint: How many digits does the computer carry, and how many are needed after squaring?
explain: The formula is right and the recipe is poor. Longley's data show it: in single precision the coefficient of prices even comes out with the wrong sign.

=== skill | ols.sampling-uncertainty | Sampling uncertainty
practice: Print the standard error beside every slope, and say which of the four levers made it large or small.
diagnostic: the noise, the sample size, the spread of x, and how far the other regressors repeat x
risk: a slope quoted without its error, or a band for the line read as a band for single cases

--- v1
You test fertiliser on 60 fields and choose the doses yourself, from 0 to 100 kilograms. Yield is known to rise on a straight line. Which doses give the sharpest slope?

- [x] Half of the fields get none, and half get 100. :: The spread of x is as wide as it can be, so the error is as small as it can be.
- [ ] Fifty kilograms everywhere, to treat all fields alike. :: Without a spread in x there is no slope to estimate.
- [ ] Doses between 40 and 60, close to what farmers use. :: The narrow spread makes the error several times as large.
- [ ] Doses spread evenly from 0 to 100, so that none is left out. :: That is wise if you doubt the straight line. The error is 1.7 times as large.
hint: Where does the spread of x stand in the formula?
explain: The variance of the slope falls with the spread of x. The two ends give the widest spread, and a third dose in the middle would test the straight line.

--- v2
The slope of x is 0.80 (0.05) in 400 rows. A second regressor joins, and the slope is 0.80 (0.22). What happened?

- [ ] The newcomer brought noise into the data. :: Another regressor never makes the residuals larger.
- [ ] The first error was too small to be true. :: Both are right. They belong to two different questions.
- [ ] The sample has become smaller. :: There are 400 rows in both.
- [x] The newcomer explains most of x. :: Little of x is left to learn from. The factor 1 − R² of x stands in the denominator.
hint: Which of the four levers has moved?
explain: The error grew by a factor of 4.4. So only about one twentieth of the variation of x is left once the newcomer is held fixed.

--- v3
"The 95 % band around our line is only 3,000 euros wide, so we can price a single flat to within 3,000 euros." What is wrong?

- [ ] A band must be widest in the middle. :: It is narrowest there. That is not the mistake.
- [ ] Prices have no 95 % band. :: They do, and it is much wider.
- [x] The band is for the average of such flats, and single flats stray much further. :: Add the spread of the residuals to it.
- [ ] Nothing: the band holds 95 % of the flats. :: In Californian school data the band for the line holds 15 % of the districts.
hint: Does the band shrink when more flats are observed? Do the flats become more alike?
explain: One band is for the line, and it shrinks as data come in. The other is for a single case, and it does not.

=== skill | ols.t-inference | t inference
practice: Report the slope with its error and its interval, and say which effects the interval still allows.
diagnostic: the degrees of freedom, the width of the interval against effects that matter, and how many tests were made
risk: a probability given to the parameter, or "no effect" read out of a large p

--- v1
A price cut raises sales by 1.2 %, with a 95 % interval from −0.5 to 2.9. It pays from 0.5 % upwards. What do you write?

- [ ] "The price cut has no effect." :: The interval holds 2.9 as well as zero.
- [x] "The data allow a small loss and a clear gain." :: The interval lies on both sides of the point where it pays.
- [ ] "It probably works, since most of the interval lies above zero." :: An interval gives no probabilities to the values inside it.
- [ ] "We repeat the test until it is significant." :: Whoever repeats long enough finds a star by chance.
hint: Which effects can the data not rule out?
explain: A wide interval says that the study was too small for the question. It does not say that the answer is zero.

--- v2
Eight observations, two coefficients, slope 2.0, error 0.9. The package says p = 0.07. A colleague uses the normal distribution and gets 0.03. Which p do you print?

- [x] The one with 6 degrees of freedom. :: The error was estimated from six directions only, so large values of t are common.
- [ ] The smaller one. A t of 2.2 is above 1.96. :: The 1.96 belongs to large samples. Here the limit is 2.45.
- [ ] The average of the two. :: They answer the question under two different laws, and only one of these applies.
- [ ] Neither. Eight observations are too few for any test. :: With normal errors the t test is exact even here.
hint: How many directions are left for the residuals?
explain: With few observations the standard error is itself uncertain. The t distribution counts that in, and the normal does not.

--- v3
"p = 0.04, so the chance that the effect is real is 96 %." What is wrong?

- [ ] It should say 95 %, the level of the test. :: No level turns p into the chance that an effect is real.
- [ ] p must be below 0.01 for such a claim. :: A smaller p does not change what p is.
- [ ] The sentence is right: 1 − p is the chance of an effect. :: That is the misreading itself, written as a formula.
- [x] p is computed as if there were no effect. :: So it cannot say how likely it is that there is none.
hint: Under which assumption is p calculated?
explain: p is the chance of data at least this far from zero, if the effect is zero. The chance that the effect is zero needs a view of how common such effects are.

=== skill | ols.gauss-markov | Gauss-Markov conditions
practice: Ask of each failed assumption whether it makes the errors go with x, and only then what it does to the standard error.
diagnostic: what could move both x and y, how x was measured, and which observations share an error
risk: a clean picture of the residuals taken as proof that nothing was left out

--- v1
You regress the harvest of 500 farms on irrigation. The residuals are skewed and their spread is even. Farms on good soil irrigate more, and the soil was not recorded. What comes first?

- [ ] The skewness: take logarithms. :: With 500 farms a skewed error costs nothing.
- [ ] The standard error: use HC3. :: That is a good ruler laid at the wrong place.
- [x] The soil: find a record of it. :: It goes with x and moves y, so the slope itself is off. Water that was given by chance would do as well.
- [ ] The sample: ask 5,000 farms, so that chance plays no part. :: More data make a wrong slope look certain.
hint: Which of these moves the centre of the slope?
explain: First what is missing, then who is independent of whom, then the spread, and normal errors last.

--- v2
You draw the residuals against x. They are above zero at both ends and below zero in the middle, with an even spread. What does the picture say?

- [x] The relation is curved, so the slope depends on where x lies. :: The average of the residuals moves with x, and a line cannot follow.
- [ ] The spread grows with x, so the errors need HC3. :: A fan keeps its middle at zero. Here the middle moves.
- [ ] A variable that goes with x was left out. :: Perhaps. But what goes with x in a straight line never shows here.
- [ ] That all is well: the residuals add up to zero. :: They always do. The picture shows how they do it.
hint: Where is the middle of the cloud at small, medium and large x?
explain: A line removes the straight part of the relation and leaves the curve behind. Fit the curve, or say for which range of x the slope is meant.

--- v3
"Gauss and Markov proved that least squares is the best method, so we tried nothing else." What is wrong?

- [ ] The theorem needs normal errors. :: It does not. That is its strength.
- [ ] The theorem holds only in large samples. :: It holds in every sample.
- [ ] The sentence is right: the best is the best. :: Best among whom?
- [x] It compares linear, unbiased estimators only, and asks for an even spread. :: With long tails a line of smallest distances can be sharper.
hint: Which words stand between "best" and "estimator"?
explain: The theorem is about a race with an entry condition. With an uneven spread, or with methods that are not linear, somebody else can win.

=== skill | ols.robust-standard-errors | Robust standard errors
practice: Report HC3 errors with the largest leverage beside them, and fit the line again without that observation.
diagnostic: the largest leverage, and the robust error over the ordinary one
risk: a t statistic built on one average spread when the wide spreads sit where x is far out

--- v1
You explain rent by floor area for 60 flats. The residuals spread out as flats get larger. What do you report?

- [x] The least-squares slope with an HC3 standard error. :: The slope is still centred on the truth. Only its error needs repair, and HC3 is the safest repair at this size.
- [ ] The slope of the flats below 100 square metres only. :: That answers a question about small flats and drops the ones that decide the slope.
- [ ] The unbiased slope with its ordinary error, as the package prints it. :: An unbiased slope can carry a wrong error. Here the ordinary one is too small.
- [ ] No standard error at all, as an assumption fails. :: One assumption fails, and a formula exists that does not need it.
hint: Which part of the output depends on an even spread?
explain: An uneven spread leaves the slope in the right place and breaks its ordinary error. HC3 mends the error.

--- v2
For one slope a package prints three errors: ordinary 0.014, HC0 0.052, HC3 0.066. The largest leverage is 0.25. What do you look at next?

- [ ] Whether the residuals are normal. :: Normality does not separate these three numbers.
- [ ] The average of the three errors. :: They rest on different assumptions, and an average of them rests on none.
- [ ] The R², to decide which error to trust. :: R² knows nothing of spread or leverage.
- [x] The slope without the observation at 0.25. :: HC0 and HC3 differ only through leverage, so few observations carry this slope.
hint: What separates HC0 from HC3 in the formula?
explain: The weights of HC0 and HC3 differ by the leverage alone. A gap between them says that a few observations carry the slope.

--- v3
"We tested for an uneven spread, did not reject, and so used ordinary standard errors for our 45 firms." What is wrong?

- [ ] The test should have been run at 10 %, to be careful. :: A looser level does not turn silence into evidence.
- [x] With 45 firms the test often misses an uneven spread. :: A test that does not reject has not shown that the spread is even.
- [ ] Ordinary errors are never valid. :: They are exact when the spread is even. The trouble is that nobody knows it is.
- [ ] Nothing: that is what the test is for. :: Simulation studies advise against letting the test choose the formula.
hint: What has a test said when it does not reject?
explain: Use HC3 from the start. It costs little when the spread is even and saves you when it is not.

=== skill | ols.clustered-errors | Clustered standard errors
practice: Cluster where the treatment was given or the sample was drawn, and say how many clusters changed.
diagnostic: the number of clusters on the smaller side of the comparison
risk: thousands of rows counted as news when only a few states, schools or villages moved

--- v1
A reform reaches 15 of 40 districts and is the same for everyone in a district. You have the marks of 90,000 pupils. How do you compute the standard error?

- [ ] Robust errors by pupil, because 90,000 is a large sample. :: Pupils of one district share the reform and its shocks. They are not 90,000 pieces of news.
- [x] Clustered by district, with a wild cluster bootstrap beside it. :: Districts are the pieces, and forty of them are few enough to check the formula.
- [ ] Clustered by school, the smallest natural group. :: The schools of one district still share the reform.
- [ ] Ordinary errors, with a dummy for every district. :: The dummies would explain the reform away: nothing about it varies inside a district.
hint: At which level was the reform given?
explain: The reform came to whole districts, so a district is one piece of news about it.

--- v2
A table reports 51 clusters, 12,400 observations and a clustered t of 3.1. One state changed its law. What do you look at first?

- [ ] The 51 clusters, which is more than fifty. :: What counts is how many clusters changed, and that is one.
- [ ] The 12,400 observations, which make the t reliable. :: They come from 51 states, and only one of them speaks about the law.
- [x] The single state that changed its law. :: One treated cluster fits its own effect perfectly, so the error comes out far too small.
- [ ] The residuals, to see whether they are normal. :: Normal residuals would not repair a comparison that rests on one state.
hint: How many pieces of news are there about the law?
explain: With one treated cluster, clustered errors raise false alarms most of the time.

--- v3
"Marks within a class are alike, so we clustered by class, although every pupil drew their own lot." What is wrong with the reason?

- [x] Likeness alone does not count, because the lot fell on pupils. :: The lots of two classmates are unrelated, so their errors do not add up against the effect.
- [ ] They should have clustered by school. :: The same reason fails at every level when each pupil draws a lot.
- [ ] Clustering moves the estimated effect. :: The formula for the error never touches the estimate.
- [ ] Nothing: errors that are alike always need clusters. :: They need them when the treatment or the sample also comes in clusters.
hint: When do the errors of two classmates push the estimate the same way?
explain: Errors add up when classmates share both the shock and the treatment. Here they share only the shock.

=== skill | ols.serial-correlation | Errors that remember
practice: Look for the memory in the model first, then use a long stretch or slow cosines with the critical values made for them.
diagnostic: how a residual correlates with the one before it, and how far the outcome overlaps with itself
risk: a t of four made from one year that is counted again and again
after: ols.robust-standard-errors

--- v1
Every month for forty years you regress the return over the next twelve months on today's dividend yield. What do you do about the errors?

- [ ] HC3, against the uneven spread of returns. :: It repairs the spread and leaves the overlap of eleven months as it is.
- [ ] Newey–West with one lag. :: The overlap alone reaches eleven months back.
- [ ] Leave them as they are. Monthly returns hardly remember. :: The outcome is the sum of twelve months, and its neighbour holds eleven of them.
- [x] Slow cosines, or a long Newey–West stretch with its own critical values. :: Neighbouring outcomes share eleven months, so one piece is a long stretch of time.
hint: How many months do two neighbouring outcomes share?
explain: The overlap builds a memory of eleven months into the errors. Choose a method that keeps it.

--- v2
A table has 200 quarters. A residual correlates at 0.87 with the one before. The errors are Newey–West with 2 lags, and t is 2.4 against 1.96. What do you ask for?

- [x] A longer stretch and a higher bar. :: Two lags cut off most of a memory of 0.87, so the error is too small.
- [ ] Fewer lags. Each lag costs a degree of freedom. :: Fewer lags would hide even more of the memory.
- [ ] No change. Newey–West errors are consistent. :: That is a promise about stretches that grow with the sample, not about two lags.
- [ ] A test of whether the residuals are normal. :: The question is how they hang together, not what shape they have.
hint: After how many quarters does a memory of 0.87 fade?
explain: A memory of 0.87 still holds a half after five quarters. Two lags miss most of it.

--- v3
"We used Newey–West with 20 lags and compared t with 1.96." What is wrong?

- [ ] Twenty lags are too many, for a year has only four quarters. :: For 240 quarters the newer rule recommends about twenty.
- [ ] Newey–West allows four lags at most. :: The number is yours to choose. Four was a habit, not a limit.
- [x] With so long a stretch 1.96 is too low. :: The error itself becomes a rough guess. Few long stretches mean few degrees of freedom, and the critical value has to say so.
- [ ] Nothing: more lags are always safer. :: They are safer only together with a larger critical value.
hint: How many separate stretches of 21 quarters does the sample hold?
explain: The longer the stretch, the fewer of them there are. Use critical values that know it, or slow cosines with a t table.

=== skill | ols.omitted-variables | What a missing variable does
practice: Multiply how the missing variable moves the outcome by how it goes with x, and print the slope without and with it.
diagnostic: the two factors of the bias, and the robustness value beside t
risk: a variable left out because its tie to x is "not significant"
after: ols.coefficient-interpretation

--- v1
You study whether longer opening hours raise the sales of 500 shops. Large cities have both. City size correlates with opening hours at 0.09, which is not significant. What do you do?

- [ ] Leave city size out, because the correlation is not significant. :: A small correlation times a large effect on sales can still be a large bias.
- [x] Put city size in, because it moves sales. :: The bias is the product of two factors, and one of them is large. Print the slope without it and with it.
- [ ] Test city size in the regression and keep it only if it is significant. :: Whether a control belongs is a question about causes, not about its own t.
- [ ] Keep only the shops of large cities. :: That answers the question for large cities alone.
hint: Which two numbers are multiplied in the formula?
explain: The formula asks for the slope of city size on opening hours and its effect on sales. A test of one factor does not see the product.

--- v2
The slope of x is 2.0 alone and 2.0 with a control w that explains a third of what was left of y. What does this tell you?

- [ ] That w does not matter for y. :: It explains a third of what was left of y.
- [ ] That x is free of every bias. :: It is free of the bias from w. Nothing is said about what was not recorded.
- [x] That w hardly goes with x. :: One factor of the product is large, so the other must be close to zero in this sample.
- [ ] That w should be taken out again. :: Keeping it makes the standard error of x smaller.
hint: The slope did not move, so the product is zero.
explain: A control that explains y and leaves the slope alone is unrelated to x. It still sharpens the estimate.

--- v3
"Our effect has t = 3 in 40,000 observations, so a hidden confounder would have to be very strong." What is wrong?

- [x] With so many observations a very weak confounder is enough. :: The robustness value is about t over the root of the sample size, here 1.5 %.
- [ ] A t of 3 is too small to be significant. :: It is significant. The claim is about something else.
- [ ] Confounders matter only in small samples. :: Their bias does not fade as the sample grows.
- [ ] Nothing: a larger t always needs a stronger confounder. :: At a given sample size that is true. Here the sample does most of the work.
hint: Divide 3 by the square root of 40,000.
explain: The value is near 3/200, or 1.5 %. Precision and sturdiness are different things.

=== skill | ols.bad-controls | Good and bad controls
practice: For each control write one sentence that says why it comes before x and what it blocks.
diagnostic: when each control was settled, before x or after it
risk: a consequence of x held fixed, which can turn a gain into a loss
after: ols.omitted-variables

--- v1
Patients get a new drug or an old one by lot. You also know their blood pressure a month later. You want the effect of the drug on survival. What do you do with the blood pressure?

- [ ] Hold it fixed, because it goes with survival. :: It is a step on the way. Holding it fixed hides what the drug does through it.
- [ ] Hold it fixed if it differs between the groups. :: If it differs, that is an effect of the drug and even less a control.
- [ ] Use only patients with normal blood pressure. :: Selecting by a consequence is the same mistake in another form.
- [x] Leave it out, because the drug may have moved it. :: It was measured a month after the drug was given. Report it as an outcome of its own.
hint: Was it settled before the lot was drawn?
explain: The lot made the groups alike before the drug. A month later the drug has already been at work.

--- v2
A table explains the pay of 900 managers by an MBA. With age held fixed, the MBA has 0.12 (0.03). With age and present position held fixed, it has 0.01 (0.03). What do you look at?

- [ ] The standard errors, which are the same in both columns. :: They say nothing about why the slope moved.
- [x] The position, which came after the MBA. :: It may be how the degree pays. Holding it fixed takes that way out of sight.
- [ ] The number of controls, which is still too small. :: More controls of this kind would hide more of the effect.
- [ ] Whether the MBA is significant in the last column. :: The last column answers a question nobody asked.
hint: What does an MBA do for a career?
explain: If the MBA pays through promotion, the position is a step on the way. The first column is the one for the whole effect.

--- v3
"To be safe we put in all 60 variables of the survey." What is wrong?

- [ ] Sixty variables always use up too many degrees of freedom. :: In a large survey they do not. The danger is of another kind.
- [ ] They should keep only the significant ones. :: Significance does not separate causes from consequences.
- [x] Some may be consequences of x or y, and those create bias. :: More is not safer. What counts is where each variable stands.
- [ ] Nothing: a variable that does not matter gets a coefficient near zero. :: A consequence gets a large coefficient, and it bends the one you want.
hint: Can a control make a fair comparison unfair?
explain: One control settled after x can undo even a lot. Choose controls by their place, not by their number.

=== skill | ols.quantile-regression | Lines at other places than the average
practice: Draw the slope against the quantile with a bootstrap band, beside the least-squares slope.
diagnostic: how many observations lie beyond the line, and the bootstrap error over the package's own
risk: an error that takes one density for every row although the lines fan out
after: ols.coefficient-interpretation

--- v1
You have the rents and sizes of 900 flats. You want to know whether one more square metre costs more at the dear end than at the cheap end, among flats of equal size. What do you do?

- [ ] Fit a line to the 90 dearest flats, and one to the 90 cheapest. :: Both groups are chosen by their rent, so the one holds mostly large flats and the other small ones.
- [ ] Fit one line, and one line 1.28 standard errors higher. :: The error of a slope says how sure the average is. It does not say how flats differ.
- [x] Fit lines at 10, 50 and 90 % to all 900 flats. :: Each line follows one place among flats of equal size, and every flat has a say.
- [ ] Fit one line to the logarithm of rent. :: That is still one slope for all places.
hint: Which places should be compared, and among which flats?
explain: Quantile lines compare places among flats of equal size. Choosing flats by their rent changes the question.

--- v2
For the slope at 90 % a package prints a standard error of 0.013. The bootstrap with 400 draws says 0.027. The data fan out. What explains the gap?

- [ ] Four hundred draws are too few. :: They pin down a standard error to about 4 %, not to a factor of two.
- [x] The package takes one density for all rows. :: Where the data spread out each place is thinner, and the package does not see it.
- [ ] The line at 90 % is biased. :: Both numbers belong to the same line. They differ about its spread.
- [ ] The bootstrap always gives larger errors than a formula does. :: With an even spread the two agree.
hint: Which density stands in the formula, and for which row?
explain: The error of a quantile line depends on how crowded the line is at each x. One density for all rows is right only when the lines are parallel.

--- v3
"Among 300 households the line at 99 % has a slope of 1.4, so the top has a taste of its own." What is wrong?

- [ ] Quantile lines need normal errors. :: They need no shape at all.
- [ ] A slope at 99 % cannot be larger than 1. :: It can. Nothing limits it.
- [ ] Nothing: all 300 have a say in the line. :: They do, but at the edge few of them can move it, and those few are chance.
- [x] About three households lie above that line. :: At the edge a handful of points decides, and the slope could be anything.
hint: How many households live beyond the line?
explain: Count the observations beyond a line before you explain its slope. With 300 rows 90 % leaves thirty, and 99 % leaves three.

=== skill | ols.quantile-interpretation | Places and persons
practice: Name the place and the group: the 90th percentile among people alike in x, or of everybody.
diagnostic: whether people could have changed rank, and whose percentile the question is about
risk: a change at a place reported as the gain of a person
after: ols.quantile-regression

--- v1
By lot, half of 2,000 farms get free seed. The 10th percentile of the harvest is 80 kilograms higher with it. Which sentence do you print?

- [x] "With the seed the 10th percentile is 80 kilograms higher." :: It names the place and claims nothing about any farm.
- [ ] "The weakest farms harvest 80 kilograms more when they get the seed." :: The farm at that place with the seed need not be the farm at that place without it.
- [ ] "Every farm gains at least 80 kilograms." :: Other places may gain less, and single farms may lose.
- [ ] "The seed is of no use to good farms." :: This row says nothing about other places.
hint: Is the 10th percentile a farm?
explain: The lot gives two fair pictures of the whole distribution. It does not say which farm went where between them.

--- v2
Log pay on years of school has the slopes 0.05 at 10 %, 0.08 at 50 % and 0.12 at 90 %, each with an error of 0.01. What do they show?

- [ ] Able people gain more from school. :: Ability is not in the data. The place at 90 % may be held by luck.
- [ ] More school for all would make pay more equal. :: That is about the percentiles of everybody, and these are about people with equal schooling.
- [ ] The average return to a year is 0.08. :: That is the slope of the median, and the average can differ.
- [x] Among people with more school pay is spread wider. :: The upper place rises faster than the lower one, so they move apart.
hint: What happens to the distance between two of the lines?
explain: Slopes that grow with the quantile say that the distribution widens. Who stands where in it is another question.

--- v3
"Our line at 90 % has a slope of 0.69. So if every income rises by one franc, the town's 90th percentile of spending rises by 0.69." What is wrong?

- [ ] The slope at the median should be used. :: That line answers for another place, but still among families with equal incomes.
- [x] The town's percentile mixes families from many places. :: A rich family of middling appetite can stand at the town's 90th percentile.
- [ ] A slope says nothing about a rise of only one franc. :: It is exactly about small changes.
- [ ] Nothing, as long as the line fits. :: A perfect line still answers for families with equal incomes.
hint: Who stands at the 90th percentile of the whole town?
explain: The answer for the whole town is an average of the slopes at many places. For Engel's families it is 0.58, not 0.69.
