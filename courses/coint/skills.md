=== skill | coint.unit-roots | Unit-root testing
practice: Name the trend and the lags the test allows, and report which share of yesterday the series may keep.
diagnostic: a test that starts from "it is a walk" beside one that starts from "it has a home"
risk: writing "it has a unit root" because one weak test did not reject
after: forecast.rolling-evaluation, var.granger-forecasting

--- v1
You have 25 years of quarterly inflation, and the Dickey–Fuller test gives p = 0.21. Your model needs to know whether inflation comes home. What do you do?

- [ ] Treat inflation as a random walk. The test did not reject one. :: With 100 quarters the test also misses a root of 0.95 in 87 samples of 100.
- [ ] Take changes in any case, to be on the safe side. :: If inflation comes home, changes throw away the pull towards home.
- [ ] Try other lag lengths until the test rejects. :: Such a search finds a rejection among true walks as well.
- [x] Report the roots that fit, and run the model both ways. :: Then a reader sees whether the answer hangs on something the data cannot settle.
hint: What does this test say when the truth is 0.95?
explain: No rejection means that the test could not tell. Report the range, and what depends on it.

--- v2
The log of a country's output. With a constant the test statistic is −1.1, against a line of −2.88. With a constant and a trend it is −3.9, against −3.43. What do you read?

- [ ] The first. It is the simpler test and the safer one. :: It asks whether output returns to one level. For a series that grows the answer is known.
- [ ] Neither, because the two contradict each other. :: They answer two questions: does it return to a level, and does it return to a line?
- [x] The second: output seems to come home to a straight line. :: The trend belongs in the question when the series grows, and it changes the line too.
- [ ] The second, but against −2.88. :: With a trend in the regression walks reach −3.43 in 5 % of samples. Each version has its own line.
hint: To what could a growing series come home?
explain: Choose the deterministic part from the plot and from theory before you look at the test, and use its own critical value.

--- v3
"The unit root was rejected, so nothing is left of the shock of three years ago." The estimated root is 0.95 a quarter. What is wrong?

- [x] Half is still there, since 0.95 to the power 12 is 0.54. :: The test says that surprises fade. The root says how fast.
- [ ] A rejected unit root means that the shock is permanent. :: The other way round: a unit root keeps shocks for ever.
- [ ] The test should have used monthly data. :: It would not change how much is left after three years.
- [ ] Nothing. A series without a unit root forgets its shocks. :: It does so in the end. Here half is gone after three and a half years.
hint: Multiply 0.95 by itself twelve times.
explain: "Comes home" and "is home" are two claims. Give the time in which half of a surprise fades.

=== skill | coint.spurious-regression | Spurious regression
practice: Look at the memory of the residuals before you read any t statistic of a regression in levels.
diagnostic: the Durbin–Watson statistic, and the same regression with yesterday's values of both series
risk: calling two series related because both of them wander

--- v1
House prices on the number of mobile phones, both in logs, 120 quarters: t = 19 and a Durbin–Watson statistic of 0.09. What do you do next?

- [ ] Look for more years, so that the estimate becomes surer. :: Between two walks t grows with the record. More years make a false tie look better.
- [ ] Use a standard error that allows for four quarters of memory. :: At 0.09 the residual keeps some 95 % of its last value. Four quarters repair little.
- [x] Add last quarter's values of both and look again. :: A tie made of memory disappears. A real one leaves something.
- [ ] Report $R^2$ as well, since a high one supports the t statistic. :: Two walks give a high $R^2$ for the same bad reason.
hint: What does 0.09 say about today's residual and yesterday's?
explain: First find out whether the regression counts evidence or memory. Yesterday's values of both series take the memory out.

--- v2
The same pair twice. In levels: t = 11, Durbin–Watson 0.2. With last month's values of both added: t = 6, Durbin–Watson 2.0. What do you conclude?

- [ ] The tie is spurious: t fell when memory was allowed for. :: It fell from an inflated number to one that is still far above 2.
- [x] There is a tie. Read the second t statistic. :: Its residuals forget each other, so the usual table applies.
- [ ] The first regression is better: its t is larger. :: Its t counts the same swing many times.
- [ ] Nothing. The two regressions disagree. :: They agree that a tie is there. They disagree about how sure one can be.
hint: In which of the two may you use the table of t?
explain: The cure does not always kill the tie. Here it only tells how much evidence there really is.

--- v3
"With forty years of monthly data, a t statistic of 10 cannot be an accident." What is wrong?

- [ ] Forty years are too short for a claim like that. :: With eighty years two strangers would reach 14 as easily.
- [ ] A t statistic should be compared with 2.6 when there are many months. :: The table's line is about regressions whose errors forget. No line near 2 helps here.
- [ ] Nothing. A t statistic of 10 is beyond any table. :: Beyond the table for independent errors. For walks that table does not hold.
- [x] Two walks that never met reach 10 in half of such records. :: Their t grows like the root of the number of months.
hint: How does t behave when two walks are watched for longer?
explain: Between walks the size of t measures how long you watched, and not how close they are.

=== skill | coint.engle-granger | Engle-Granger cointegration
practice: Test the gap that theory names with the ordinary line, and an estimated gap with the line made for residuals.
diagnostic: the slope from both sides, and its path as years are added
risk: finding a tie with a table that does not know the slope was searched for

--- v1
Is the price of petrol tied to crude oil? A litre holds a known amount of crude, so the slope of the tie is known. What do you do?

- [ ] Estimate the slope first. Data are better than any theory. :: An estimate moves the line of the test from −2.86 to about −3.37 and buys nothing here.
- [x] Use the known slope, and test the gap with the ordinary line. :: Nothing was searched for, so the ordinary Dickey–Fuller table holds.
- [ ] Regress the changes of one price on the changes of the other. :: That drops the gap, and the gap is what you ask about.
- [ ] Compute the gap, but use the line for residuals, to be careful. :: That line pays for a search nobody made, and you would miss true ties more often.
hint: What does the line for residuals pay for?
explain: A slope from theory makes the gap an ordinary series. Keep the other table for slopes that least squares has chosen.

--- v2
A residual test with two series on the right: t = −3.3. The ordinary line is −2.86, the test's own −3.78. The slopes have t statistics of 25 and 31, and $R^2$ is 0.97. What do you read?

- [ ] A tie, because −3.3 is beyond −2.86. :: Three walks that never met pass −2.86 in about 30 samples of 100.
- [ ] A tie, because both slopes are highly significant. :: Between walks a t of 25 is easy to get, tie or no tie.
- [ ] A tie, because $R^2$ is close to one. :: Two series that both grow give a high $R^2$ whatever stands between them.
- [x] No tie shown, because −3.3 does not reach −3.78. :: The line depends on the number of series that least squares could choose from.
hint: Which of these numbers knows that two slopes were estimated?
explain: Of the whole printout, only the residual's t against its own line speaks about the tie.

--- v3
"The first test found no tie, so I added the exchange rate, wages and oil. Now the residual comes home: p = 0.02 by the Dickey–Fuller table." What is wrong?

- [ ] Oil prices have no unit root, so they do not belong there. :: They may or may not. The mistake would be the same with four perfect walks.
- [x] Each added series calms the residual, whether it belongs there or not. :: With four strangers on the right, two samples of three pass that table.
- [ ] The first test had already shown that there is no tie. :: It had not found one, which is less.
- [ ] Nothing. Leaving out a series can hide a tie. :: It can. But then the longer list needs its own line, which is far lower.
hint: What happens to a sum of squares when you add a column?
explain: Least squares uses every column to make the residual calm. The table must know how many it had.

=== skill | coint.johansen | Johansen rank analysis
practice: Fix lags, seasons and the constant, test theory's tie first, and take the line from dice as long as your record.
diagnostic: the largest squared correlation beside what strangers of the same number and length reach
risk: taking the luck of a wide search for a tie

--- v1
Six series, 48 quarters. The usual table says "two ties at the 5 % level". Theory names one of them. What do you do first?

- [x] Test theory's tie, against dice that search only there. :: A narrow question loses little of a true tie and most of the luck.
- [ ] Report two ties, because the table is made for this test. :: It is made for long records. With one past change in the model, six strangers in 48 quarters pass its first line about every second time.
- [ ] Add two more series, so that the system is complete. :: Each added series gives the search more to try and the record more to carry.
- [ ] Use fewer lags until the second tie becomes clearer. :: Lags follow from what the shocks remember, and not from the answer you would like.
hint: What makes the best of dice look good?
explain: Luck grows with the number of series and shrinks with the length of the record. Theory is the cheapest way to make a search small.

--- v2
Four series over 300 months. The trace statistics are 71, 40, 14 and 3, and the 5 % lines are 48, 30, 15.5 and 3.8. How many walks drive the four?

- [ ] One. :: That would need three ties, and the third row, 14, does not pass its line.
- [x] Two. :: Two rows pass, so there are two ties, and four less two is two.
- [ ] Three. :: That would be the count if only the first row passed.
- [ ] Four. :: Then no row would pass at all.
hint: Count the rows from the top that pass, and subtract from four.
explain: Each tie takes one walk away. Read downwards and stop at the first row that fails.

--- v3
"All four rows pass, so we have the strongest result there is: four ties among four series." What is wrong?

- [ ] Four ties cannot come out of this method. :: They can, and it happens when one of the tests is wrong or when the series come home.
- [ ] The line for the last row is too low, so it passes too easily. :: They may be in short records. But the reading would be wrong with any line.
- [x] No series is a walk, since every combination comes home. :: If every combination comes home, so does each series alone. Then there is nothing to tie.
- [ ] Nothing. Each row is a separate test. :: They are steps of one count, and a full count has a meaning of its own.
hint: What does "every combination comes home" say about a single series?
explain: Full rank means that levels can be used as they are. Go back and test each series alone.

=== skill | coint.vecm | Vector error correction
practice: Print what every series closes of the gap, with its error, and what stays after a surprise in each.
diagnostic: the loadings, the time in which half of a gap closes, and a bootstrap of what stays
risk: reading "this series moves" as "the other one moves it"

--- v1
The central bank changes its rate. You want to know how long it takes until half of the change has reached mortgages. The two rates are tied. What do you do?

- [ ] Regress the level of the mortgage rate on the level of the other rate. :: That slope says how much arrives in the end, and not when.
- [ ] Correlate the changes of the two rates in the same month. :: That sees only what arrives at once.
- [x] Regress each rate's change on the last gap, and compute a half-life. :: Together they say which share of a gap is closed in a month.
- [ ] Test whether the gap has a unit root, and report the p-value. :: That says whether it closes. You want the speed.
hint: Which number knows the share of a gap that is closed each month?
explain: If a share s is closed each month, half is gone after log 0.5 divided by log(1 − s) months.

--- v2
The gap is spot price less futures price. The spot price has the loading −0.30 (error 0.04), the futures price 0.02 (error 0.04). News moves the futures price up by one, and the spot price stays. Where do they meet?

- [ ] One down for the futures price, back to the spot price. :: That is what happens when only the futures price gives way. Here it hardly does.
- [ ] Half way between the two. :: Half way needs loadings of the same size.
- [ ] Nobody can say: 0.02 is not significant. :: A loading near zero with a small error is the most telling number here.
- [x] Close to the futures price's new level. :: The spot price closes nearly all of the gap, so the step of the futures price stays.
hint: Who gives way?
explain: The weight of each price in what stays is the share that the other one closes: 0.30/0.32 for the futures price.

--- v3
"Wages close 20 % of the gap between wages and prices each quarter, and prices close nothing. So prices drive wages, and a price freeze would stop wages." What is wrong?

- [x] The loading says who moves, and not who is the cause. :: Those who set wages may have looked ahead. A freeze would change what they expect.
- [ ] A loading of 20 % is too small to matter. :: Half of a gap is then closed in about three quarters, which is quick.
- [ ] The loading of prices must be the opposite of the loading of wages. :: Loadings need not add up to anything.
- [ ] Nothing. Prices do not answer to the gap. :: That says that prices carry what stays. It does not say what a new policy would do.
hint: Would the same regression look different if wages foresaw prices?
explain: Adjusting and foreseeing leave the same loadings. The effect of a policy needs an experiment, or a shock with a name.

=== skill | coint.kalman-filter | Kalman filtering
practice: Report the share of a surprise that the filter believes, and test the scaled surprises for size and memory.
diagnostic: the surprises, each divided by its own standard error: a mean square near one and no memory
risk: trusting an error band that never looks at the data

--- v1
A river gauge is replaced, and the new one is half as noisy. Your filter still uses the old noise variance R. What do you do?

- [ ] Nothing, because a filter adapts to the readings it receives. :: The level adapts. The gain follows from Q and R alone and stays where it was.
- [x] Put the smaller R into the filter from that day on. :: The gain then rises by itself, by the right amount.
- [ ] Set the gain to 1 and trust the new gauge from now on. :: Half as noisy is not free of noise. A gain of 1 throws the past away.
- [ ] Start a new filter on that day and forget the old one. :: What the old readings taught about the level is still true.
hint: Which number describes the gauge, and which describes the river?
explain: The gain is P/(P + R). Change what you know about the noise and the rest follows.

--- v2
The scaled surprises of 200 days have a mean square of 1.0. Each has a correlation of −0.35 with the one before. What does that say?

- [ ] The filter is fine: the mean square is one. :: Size is one half of the test. Memory is the other, and here there is some.
- [ ] The filter believes too little of each surprise. :: Then surprises of one sign would follow each other, and the correlation would be positive.
- [x] The filter believes too much of each surprise. :: It overshoots, and the next reading pulls it back, so the signs alternate.
- [ ] The level has a cycle of two days. :: A gain that is too large makes this pattern out of pure noise.
hint: Picture a level that jumps to every reading.
explain: Overbelief alternates and underbelief runs. A good gain leaves surprises that forget each other.

--- v3
"The filter has known the level to within ±63 for decades. Its model must be right." What is wrong with that?

- [ ] The band should be ±126, because an interval has two standard errors. :: True of an interval, but it does not bear on whether the model is right.
- [ ] After decades of readings the band should have shrunk to zero. :: The level moves every year, so its last value never becomes certain.
- [ ] Nothing. A steady band is the sign of a model that fits. :: A steady band is the sign that many years have passed.
- [x] The ±63 follows from Q and R, whatever the river did. :: The formula for the band does not contain the readings.
hint: Where do the data enter the variance?
explain: Judge the model by its surprises. The band is a promise that the model makes to itself.

=== skill | coint.nowcasting | Nowcasting on a ragged edge
practice: Give every series its day of publication, and test the nowcast on the snapshot that existed on that day.
diagnostic: the record of revisions, which should have mean zero and no memory, beside two naive rivals
risk: a backtest that has seen revised figures, late releases or coefficients from the future

--- v1
On 10 January the quarter's unemployment rate is out and consumption is not. Your model has both. What do you do?

- [ ] Wait until consumption is published, so that the row is complete. :: By then half of the value of a nowcast is gone.
- [ ] Put in last quarter's consumption growth. :: The model would take an old figure for a new and exact one.
- [ ] Drop consumption from the model for good. :: It will help in three weeks, and it helped to estimate the common factor.
- [x] Use the row as it is, and let the filter skip what is missing. :: A missing figure takes its row out of the model for that quarter and nothing else changes.
hint: What does a Kalman filter do with a missing reading?
explain: The gain of a missing reading is zero. That is why state-space models own this problem.

--- v2
A nowcast was revised five times last quarter: +0.3, +0.2, +0.3, +0.1, +0.2. It was much the same in the quarters before. What does that say?

- [ ] The economy surprised everybody on the good side, again and again. :: Once or twice, perhaps. A surprise that comes every time can be expected.
- [x] It starts too low, since its next revision can be foretold. :: Then it should be raised now. A good nowcast does not lean.
- [ ] The releases are too few to say anything. :: Five in one quarter are few. The same pattern in many quarters is not.
- [ ] The nowcast improves with every release, as it should. :: It should improve, but the steps should fall on both sides of zero.
hint: Could you bet on the sign of the next revision?
explain: Given what is known today, the expected revision is zero. A row of revisions with one sign is a bias.

--- v3
"Tested on the current file from 1990 on, the nowcast misses by 0.2 points only. It is ready for use." What is wrong?

- [x] The current file holds revisions that nobody had at the time. :: The test looks into the future through the data themselves.
- [ ] A test should begin before 1990. :: More years of the same leak do not help.
- [ ] The miss should be measured in per cent of growth. :: The unit does not matter. What went into the forecasts does.
- [ ] Nothing, provided the coefficients were estimated on earlier quarters. :: That closes one door. Revised figures and publication days are two others.
hint: When was the file made?
explain: An honest test uses the snapshot of each day. Without snapshots, say so, and call the result an upper bound on quality.

=== skill | coint.dynamic-factor | Dynamic factors
practice: Print each series' tie to the factor and the share of it that is noise before you give the factor a name.
diagnostic: the products of the ties against the measured correlations, pair by pair
risk: a factor that is the average of whatever you happened to put in twice

--- v1
Your panel has twenty price series, two of production and one of employment. You want a factor for activity. What do you do?

- [ ] Take the first principal component of all 23 and call it activity. :: Twenty of 23 votes are prices, so the first component is inflation.
- [ ] Take the first two components, one of which will be activity. :: Perhaps. But nothing in the arithmetic makes the second one activity.
- [x] Choose a balanced set on activity, then look at the ties. :: A factor is an average, and its members decide what it measures.
- [ ] Standardise the series, so that prices do not dominate. :: That makes each series count the same, and there are twenty of them.
hint: Who votes?
explain: Principal components find what most of the variance shares. What that is depends on what you put in.

--- v2
In a one-factor model output has the tie 0.9 and employment 0.8. Their measured correlation is 0.35. What does that tell you?

- [x] One factor does not fit this pair, since it promises 0.72. :: Something else moves one of them, or their noises are tied against each other.
- [ ] The two are noisy, which is why the correlation is lower. :: The ties already allow for the noise. They promise 0.72.
- [ ] Nothing. Ties and correlations measure different things. :: In this model the correlation of two series is the product of their ties.
- [ ] The factor should be estimated with more series. :: More series would sharpen the ties, not close a gap of this size.
hint: Multiply.
explain: With one factor and independent noise, the correlation is the product of the ties. Compare the two for every pair.

--- v3
"Our factor uses 120 series, so it must be better than one that uses 12." What is wrong?

- [ ] No central bank can follow 120 series. :: Software can. That is not the difficulty.
- [x] Many may measure the same thing with the same noise. :: Each new series adds precision only as far as its noise is its own.
- [ ] Principal components cannot handle more than a few dozen series. :: They handle thousands.
- [ ] Nothing: the error falls with the number of series. :: It does when their noises are unrelated. Here nobody has checked.
hint: What does the sum of precisions assume about the noise?
explain: Ten versions of one survey are one survey. Count independent sources, not columns.

=== skill | coint.news | What a release changes
practice: Before a release, write down what you expect of it and its weight; afterwards print surprise times weight.
diagnostic: the diary of expected, came, weight and part of the revision, in the order of publication
risk: reading a release by its size or its sign and not by its surprise

--- v1
Three figures come out on the same morning, and the nowcast falls by 0.5. The minister asks which one did it. What do you print?

- [ ] The figure with the largest fall. :: A large fall that was expected moves nothing.
- [ ] The figure whose correlation with output is highest. :: That says something about its weight in general, not about its surprise today.
- [ ] The change that each would have caused alone. :: Those three do not add up to 0.5, because the figures share their news.
- [x] Surprise times weight for each of the three, from their joint variance. :: The three parts add up to 0.5 exactly.
hint: Which three numbers add up to the whole revision?
explain: With releases of the same moment, the weights come from one joint regression, and the parts add up.

--- v2
A survey moved the nowcast by 0.3 points on average when it came out first in the month. Since it is published two weeks later, it moves it by 0.05. What has changed?

- [ ] The survey has become worse. :: Its questions and its tie to output may be the same as before.
- [ ] The economy has become calmer, so all surprises are smaller. :: That would shrink the others as well, and nothing here says so.
- [x] Others now bring the same news before it. :: What is already known cannot surprise.
- [ ] The model no longer trusts surveys. :: A weight follows from what is left to learn, not from trust.
hint: What did the model expect of it, then and now?
explain: The worth of a release depends on its place in the calendar. Come first and you are news, come last and you are a confirmation.

--- v3
"Investment fell by 16 %, so the nowcast must have collapsed on that day." What is missing in that sentence?

- [x] What the model had expected. :: If it expected −15 %, almost nothing happened to the nowcast.
- [ ] The share of investment in output. :: It enters through the weight. Even a large weight needs a surprise to work on.
- [ ] Whether the fall was seasonal. :: Worth checking, but a figure adjusted for the season has the same gap in the argument.
- [ ] Nothing: a fall of that size is always news. :: In the first quarter of 2009 a fall of 7 % was already expected.
hint: A release is compared with something.
explain: The nowcast moves by weight times surprise. Without the expected figure, the size says nothing.

=== skill | coint.trend-cycle | Trends and cycles
practice: Say which share of a surprise your trend keeps, and show a second decomposition that fits as well.
diagnostic: the same filter applied to simulated series that have no cycle, and the size of its past revisions
risk: reporting a cycle whose length and depth were put in by the filter
after: coint.kalman-filter, coint.unit-roots

--- v1
It is July and you must say how far output stood from its trend in the second quarter. The Hodrick–Prescott filter answers +0.4 %. What do you print?

- [ ] +0.4 %. The filter is the standard in this field. :: The last point of this filter is its weakest. Later quarters will move it.
- [x] +0.4 %, with its usual revision and a second method. :: A reader then sees whether 0.4 can be told from zero.
- [ ] Nothing until three years have passed, when the figure is final. :: The committee meets this month. A figure with its doubt is useful now.
- [ ] The figure from a smaller λ, which changes less later. :: It changes less because it calls almost everything trend.
hint: What happened to earlier last points?
explain: At the end of a record the filter sees one side only. Its own history says how much that costs.

--- v2
Growth is an autoregression: half of last quarter's distance from its mean is still there this quarter, and nothing else. Output falls 1 % short of what was expected. By the long forecast, how much lower is output in the end?

- [ ] 0 %, because output returns to its trend. :: In this model nothing pulls the level back. Only growth returns to its mean.
- [ ] 0.5 %, because half of the surprise is forgotten. :: Half of the effect on *growth* is passed on each quarter, and it adds to the first loss.
- [ ] 1 %, because the loss stays as it is. :: That holds when growth has no memory at all.
- [x] 2 %, because the falls of the next quarters add up. :: 1 + 0.5 + 0.25 + … = 1/(1 − 0.5) = 2.
hint: Add up what the surprise does to growth in all later quarters.
explain: The share that stays is one over one minus the sum of the coefficients. With momentum in growth it is above one.

--- v3
"Consumption and investment both show an HP cycle of about seven years. So they share a business cycle." What is wrong?

- [ ] Seven years is too long for a business cycle. :: The length of real cycles is not the point. This one came from the filter.
- [ ] Cycles should be compared in logarithms. :: They usually are, and it does not remove the filter's own wave.
- [x] The filter gives dice waves of about that length too. :: With λ = 1,600 a random walk gets waves of 30 quarters, whatever it measures.
- [ ] Nothing. Two series with the same period do move together. :: Two unrelated walks get the same period and still go their own ways.
hint: What does the filter do to dice?
explain: A shared length is evidence about the filter. A shared cycle needs evidence that dice could not give.

=== skill | coint.breaks | Breaks at unknown dates
practice: Say whether the date came from history or from the data, and compare the largest F with the line for a search.
diagnostic: the F statistic at every candidate date, with the date of its top and the spread around it
risk: using the table for one date after having looked at all of them
after: coint.unit-roots, coint.trend-cycle

--- v1
The yearly count of a town's floods seems to fall somewhere in the 1990s. Nobody knows of a reason. How do you test it?

- [ ] Split where the plot falls most and use the line of 3.9. :: The plot has already searched for you, and that line is for a date nobody searched.
- [x] Compute F at every year and use the line for a search. :: The line of about 8.6 pays for having looked everywhere.
- [ ] Split in the middle of the record, so that the choice is neutral. :: Neutral it is, and it can miss a break that lies elsewhere.
- [ ] Regress the count on a trend and test the slope. :: A trend is another story: a little less every year instead of one fall.
hint: Who chose the year?
explain: A test needs to know how the date was found. When the data chose it, the largest F has a law of its own.

--- v2
A hundred years of data. Of the 71 candidate dates, 1991 has the largest F, and it is 7.1. The line for a fixed date is 3.9, the line for a search 8.6. What do you report?

- [x] No break, since the best of 71 dates often reaches 7.1. :: It does so in about one record in ten without any break.
- [ ] A break after 1991, significant at the 5 % level. :: Compared with 3.9 it would be. But nobody had named 1991 in advance.
- [ ] Proof that the mean never changed. :: A small break can stay below the line. The test has not found one, and that is all.
- [ ] Two breaks. One is not enough to explain an F as large as 7.1. :: Nothing in one F points to a second break.
hint: Which of the two lines belongs to the largest of many?
explain: 7.1 is large for one date and ordinary for the best of 71.

--- v3
"The unit-root test does not reject, so every change in this river's flow is permanent." The river fell once, a century ago. What is wrong?

- [ ] The test should have been run on logarithms. :: The fall is still there in logarithms, and it does the same harm.
- [ ] A river cannot have a unit root, because water is finite. :: True in the very long run, but it does not explain why the test failed to reject.
- [ ] Nothing. Not rejecting shows that the river is a random walk. :: Not rejecting shows that the test could not tell, here for a known reason.
- [x] One break is enough to make noise look like a random walk. :: The test knows one level only and takes the fall for a hundred small steps.
hint: How many levels does the test allow?
explain: A break and a walk both leave surprises that stay. One of them has a single one.
