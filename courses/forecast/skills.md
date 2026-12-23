=== skill | forecast.series-transformations | Series transformations
practice: Forecast on the scale where changes look alike at all times, and bring back the mean or the median, whichever the decision needs.
diagnostic: whether the swings grow with the level, and whether the changes over a year look alike in every decade
risk: a total forecast by the exponential of a logarithm, which comes out too small
after: foundations.bootstrap, ols.robust-standard-errors

--- v1
You forecast the logarithm of sales for each of 300 shops. The errors have a spread of 0.5. Finance wants next month's total. What do you add up?

- [ ] The exponentials of the 300 forecasts, as the model gives them. :: Each of them is a median. For normal errors their sum falls short by 12 %.
- [ ] The 300 logarithms, and then one exponential of the sum. :: The sum of logarithms is the logarithm of a product.
- [ ] The exponentials, plus two spreads to be safe. :: Safety is a question about a range. The total itself needs the mean.
- [x] The exponentials, times the average exponential of past errors. :: That turns medians into means, and only means add up.
hint: Is a total made of typical cases or of averages?
explain: With normal errors the mean is exp(0.5²/2) = 1.13 times the median.

--- v2
A ski shop sells about 5 % more every year, and its winter peaks stand higher and higher above the summers. Which version of the monthly sales do you look at first?

- [x] The change over twelve months of the logarithm :: The logarithm makes the swings equal, and the twelve months take out the season.
- [ ] The sales minus a straight line :: The growth goes, and the peaks still get higher.
- [ ] The change from month to month :: Its swings grow as well, winter after winter.
- [ ] The average of the last twelve months :: It hides the season and keeps the growth.
hint: Two things must become equal: the size of the swings and the months.
explain: Swings that grow with the level call for a logarithm. A season that repeats calls for a change over a year.

--- v3
"Our model has the smallest error in logarithms, so its dollar forecasts are the best." What is wrong?

- [ ] Errors in logarithms cannot be compared between models. :: They can, as long as all forecast the same logarithm.
- [ ] The models should be compared by their R². :: That is measured on the same scale and has the same trouble.
- [x] The winner in logarithms need not win in dollars. :: Errors in logarithms are errors in per cent. In dollars the large cases count more, and the way back can add an error of its own.
- [ ] Nothing: the exponential keeps the ranking. :: It keeps the order of two outcomes, not the order of two average errors.
hint: In which unit is the money lost?
explain: Judge forecasts in the unit of the decision, after the way home.

=== skill | forecast.univariate-stationarity | Univariate stationarity
practice: Use the version of a series whose level, spread and memory do not depend on the date, and say what its length is worth.
diagnostic: the first autocorrelation, and whether the early and the late half look like one series
risk: the average of a series with a long memory, reported with the error of independent draws

--- v1
You want the average level of a river from 100 daily readings. Their first autocorrelation is 0.9, and each day keeps a share of the day before. How sure is your average?

- [ ] As sure as from 100 independent readings. :: Neighbouring days tell you almost the same thing twice.
- [x] About as sure as from five independent readings. :: 100 × (1 − 0.9)/(1 + 0.9) is 5.
- [ ] As sure as from 90, since nine tenths of each reading are new. :: It is the other way round: nine tenths of each deviation are old.
- [ ] Nobody can say, because averages need independent readings. :: They need an error that allows for the memory. That is all.
hint: How much of today's reading could you have guessed yesterday?
explain: A reading that could be guessed adds little. With a memory of 0.9, twenty days are worth one.

--- v2
The autocorrelations of a series start at 0.98 and fall slowly, almost in a straight line. What do you look at next?

- [x] The series and its changes :: Is there a level to come back to? A trend or a wandering level leaves exactly this trace.
- [ ] The partial autocorrelations, to count the lags of the model :: First settle whether there is a level to come back to.
- [ ] The band around the autocorrelations, which must be too narrow :: No band turns 0.98 into nothing.
- [ ] The autocorrelations at twice as many lags :: The slow fall is already the message.
hint: Which kind of series still resembles itself after twenty steps?
explain: Take the change, or the change over a year, and look again. The trace of a wandering level goes away.

--- v3
"The autocorrelation is negative from lag 12 on, so the series swings back after a year." The record has 40 months. What is wrong?

- [ ] A stationary series cannot have negative autocorrelations. :: It can. Waves have them.
- [ ] A swing would have to show at lag 1 first. :: A slow swing begins with positive values.
- [ ] Twelve lags are too few to see a swing of a year. :: More lags of the same record show more of the same arithmetic.
- [x] All autocorrelations of a record add up to −1/2. :: So some must be negative. In a short record the far lags pay for the near ones, with or without a swing.
hint: What is the sum of all sample autocorrelations of any series?
explain: Deviations from their own average add up to zero. That alone forces negative values at long lags.

=== skill | forecast.acf-pacf | ACF and PACF diagnostics
practice: Read likeness off the ACF and what one more lag adds off the PACF, and name the lags that matter before you look.
diagnostic: the squares of the partial autocorrelations, and a test at the lags you named beforehand
risk: a model built around the one spike in twenty that chance provides

--- v1
The partial autocorrelations of a long series are 0.8, −0.5, 0.03 and 0.02, and small ones follow. How many past values does your forecast use?

- [ ] One, because 0.8 is by far the largest. :: The second takes a quarter of what the first one leaves.
- [x] Two. :: After them, one more lag takes less than a thousandth of what is left.
- [ ] Four, to be on the safe side. :: Every coefficient has to be estimated. The last two cost noise and bring nothing.
- [ ] As many as the ACF shows outside its band. :: The ACF of such a series stays outside for many lags. It shows likeness and not use.
hint: Square the numbers.
explain: Two lags leave (1 − 0.64)(1 − 0.25) = 0.27 of the variance, and the lags beyond hardly change that.

--- v2
You check the errors of a daily forecast over 500 days. One of 20 autocorrelations, at lag 11, stands outside the band. The Ljung–Box test over all 20 gives p = 0.40. What do you do?

- [ ] Add a term at lag 11 to the model. :: Chance alone puts one lag in twenty outside.
- [ ] Shorten the record until the spike is gone. :: That is a search for silence, and it ends with one.
- [x] Nothing, unless eleven days mean something here. :: One spike in twenty is what chance provides. A reason known beforehand would make lag 11 a test of its own.
- [ ] Report that the errors are independent. :: The test found nothing. It did not show that nothing is there.
hint: How many of twenty lags leave a 95 % band by chance?
explain: A spike without a reason among twenty lags is what noise looks like.

--- v3
"The autocorrelation ten years back is 0.66, so the value of ten years ago belongs in the model." What is wrong?

- [x] The years between may have passed the likeness on. :: Ask what lag ten adds. Its partial autocorrelation answers that, and for the sunspots it is zero.
- [ ] Ten years are too far away to matter for next year. :: Distance is no argument. A season of ten years would reach that far.
- [ ] 0.66 is too small to be significant in yearly data. :: In three hundred years it stands far outside the band.
- [ ] Autocorrelations must be computed from changes, not from levels. :: That would answer another question.
hint: Do falling dominoes need a wire from the first to the tenth?
explain: The ACF says how alike two dates are, by whatever path. The PACF says what a direct wire would add.

=== skill | forecast.arma | ARMA dynamics
practice: Read a mixed model by the echo of a shock, beginning with φ + θ, and test its two coefficients as a pair.
diagnostic: the echo of a shock, and the gain in likelihood over a model without both terms
risk: two coefficients of opposite sign that are both significant and together say nothing

--- v1
A model of weekly orders has φ = 0.8 and θ = −0.3. This week brings a surprise of 100 orders. How many of them do you expect to return next week?

- [ ] −30 :: That reads θ alone.
- [x] 50 :: The first echo is φ + θ.
- [ ] 80 :: That reads φ alone.
- [ ] 100 :: Then neither term would be needed: every surprise would last.
hint: A shock reaches the next week by two ways.
explain: The echo starts at 0.8 − 0.3 = 0.5. In the week after it is 0.5 × 0.8 = 0.4.

--- v2
The output says φ = 0.91 (t = 14) and θ = −0.96 (t = −21). The log-likelihood is 1.1 higher than for a plain average. What do you look at?

- [ ] The two $t$ statistics, which settle the matter :: They measure the bend at one point of a long ridge.
- [ ] Whether the routine converged before it ran out of steps :: It does, on noise as well.
- [x] The gain of 1.1 in the log-likelihood :: That is all that the two terms bring together. Twice the gain is 2.2, far below any bar for two coefficients.
- [ ] How close θ is to one :: A hint of trouble, but it does not decide.
hint: What is φ + θ?
explain: The first echo is −0.05. Two large numbers cancel, and the likelihood knows it.

--- v3
"The software reports θ = 0.5. So a shock comes back at half its size, and not at twice." What is wrong?

- [x] A θ of 2 fits the same data equally well. :: Software reports the smaller twin. The half is a convention: for normal shocks the data cannot tell the two apart.
- [ ] A shock can never come back at twice its size. :: It can. The week after a holiday may sell twice what the holiday lost.
- [ ] The standard error of θ is missing, so nothing follows. :: It would tell you how sure the half is, inside the convention.
- [ ] Nothing: the likelihood has its highest point at 0.5. :: At θ = 2 with smaller shocks, if they are normal, it is exactly as high.
hint: Compute θ/(1 + θ²) for both.
explain: The two make the same forecasts and tell different stories. Do not build on the story.

=== skill | forecast.arima | ARIMA modeling
practice: Decide how long a shock lasts before you difference, and print the range for every order of differencing you could defend.
diagnostic: the first autocorrelation after differencing, where a value near −0.5 says once too often
risk: a far forecast whose range was settled by a choice that nobody mentioned

--- v1
Two models of a rate agree on the next quarter. One takes a difference first, the other does not. The board asks for a range five years ahead. What do you deliver?

- [ ] The range of the model that did better so far. :: It did better one quarter ahead. That says next to nothing about five years.
- [ ] The average of the two ranges. :: It hides the disagreement, and the disagreement is the message.
- [ ] The narrower one, because it says more. :: Narrow is a merit only if it is true.
- [x] Both ranges, and the sentence that one choice makes the gap. :: Five years ahead that choice is most of the uncertainty.
hint: What do the two models believe about a shock five years later?
explain: Near forecasts agree on the next step. Far ones depend on how long a shock lasts.

--- v2
After one difference the first autocorrelation of a series is 0.10. After two it is −0.48. How many differences do you take?

- [ ] Two, because −0.48 shows memory that a model can use. :: The second subtraction made that memory.
- [x] One. :: A value near −0.5 is the scar of one subtraction too many.
- [ ] Three, until the autocorrelation is gone. :: Every further one leaves a scar of its own.
- [ ] As many as make the variance largest. :: Here the variance goes up because noise was added.
hint: What happens to pure noise when neighbours are subtracted?
explain: Differencing noise gives −0.5 at lag 1. Go back one step when you see it.

--- v3
"The software prints a 95 % range for five years ahead. So 95 of 100 such ranges will hold." What is wrong?

- [ ] Such ranges are valid only one step ahead. :: The formula holds at every horizon, if the model is right and known.
- [ ] The multiple should be 2.58 and not 1.96. :: That is a 99 % range under the same assumptions.
- [x] It counts only the shocks to come. :: The estimates, the differencing and the world itself are taken as known.
- [ ] Nothing, if the errors pass the Ljung–Box test. :: That test looks one step ahead.
hint: What does the formula take for granted?
explain: Even the right model, learned from 60 quarters, held its 95 % range in 84 % of cases twenty steps ahead.

=== skill | forecast.forecast-diagnostics | Forecast diagnostics
practice: Regress the forecast errors on what was known when the forecast was made, and read any pattern as information left behind.
diagnostic: whether the errors can be predicted, and whether they are smaller than the noise allows
risk: a forecaster whose misses follow a pattern that nobody has looked for

--- v1
A bakery's forecast is too high after every holiday and too low after every heat wave. Its average error is zero. What do you do?

- [x] Put holidays and heat into the forecast, since both are known. :: Errors that can be predicted are information left behind.
- [ ] Nothing: an average error of zero means that the forecast is unbiased. :: Unbiased on average, and predictably wrong on days you can name beforehand.
- [ ] Widen the interval so that it covers those days as well. :: That makes every ordinary day vaguer in order to hide a mistake on a few.
- [ ] Take the average of the forecast and last week's sales. :: It may help a little and leaves the pattern where it was.
hint: Was the cause known on the evening before?
explain: The errors of a good forecast are the shocks. Nothing known beforehand can explain a shock.

--- v2
Forecast errors for one step ahead have an autocorrelation of 0.65 at the first lag. What does that say about the forecaster?

- [ ] The errors are too small to be honest. :: Smallness shows in the size of the errors and not in their order.
- [ ] The series they forecast has a unit root. :: The errors speak about the forecast. A random walk can be forecast with errors that have no memory.
- [ ] Their interval needs a wider multiple than 1.96. :: The interval is not the trouble. The centre can be moved closer.
- [x] They do not learn from their misses. :: A miss of today predicts the miss of tomorrow, so tomorrow's forecast could be repaired today.
hint: What would you do with tomorrow's forecast if you knew today's error?
explain: Errors of good one-step forecasts have no memory. The long average of inflation, for instance, stays too low for a decade.

--- v3
"Our four-quarter forecasts have errors that are correlated from one quarter to the next. So the model leaves information behind." What is wrong?

- [ ] Correlated errors are always a sign of a leak. :: A leak makes errors small. It says nothing about their order.
- [x] Neighbouring yearly forecasts share three quarters. :: So their errors must correlate. Only correlation beyond the overlap speaks against the model.
- [ ] One should test squared errors and not errors. :: Squares show a changing variance, which is a different question.
- [ ] Nothing: good errors never have any memory. :: That holds for one step ahead.
hint: Which shocks do two neighbouring forecasts of a year have in common?
explain: The error of a forecast h steps ahead is a sum of h shocks. Neighbours share h − 1 of them.

=== skill | forecast.rolling-evaluation | Rolling evaluation and leaks
practice: Cut the file at each origin, rebuild everything from what is left, and forecast one step beyond it.
diagnostic: whether any forecast moves when everything after its origin is overwritten with nonsense
risk: a trial on past data that holds a piece of the future

--- v1
You want to try a forecast of weekly sales on three years of data. The routine picks its lags by cross-validation and scales every column. How do you set up the trial?

- [ ] Scale and pick the lags once, then roll forwards. :: Scale and lags would then know the weeks they are judged on.
- [ ] Shuffle the weeks into ten folds and average the errors. :: A week would be predicted from the week after it.
- [x] At every origin, scale, pick lags and fit on the weeks before. :: Then the trial judges the whole routine, with its choices.
- [ ] Fit on two years and report the fit there. :: That is flattery by the data that made the fit.
hint: Which steps look at the numbers?
explain: Every step that has looked at the data belongs inside the loop.

--- v2
A new input lowers the error of a trial from 40 to 22. In daily use the error stays at 40. The input is an index that its publisher smooths. What do you look at?

- [x] Whether the smoothing uses the days after each date. :: A smoothed value of last March may hold April. The value published today cannot hold tomorrow.
- [ ] The length of the record on which the trial was run. :: Too short a record gives a noisy result, not one that is off by a half.
- [ ] Whether the input is significant in the regression. :: It will be. That is what a leak looks like.
- [ ] Whether the model should be refitted more often. :: Refitting does not turn 40 into 22.
hint: When was the value for a given day known in its final form?
explain: A trial that beats daily use by far has seen something that daily use cannot see.

--- v3
"We used only data up to each origin, so there cannot be a leak." The target is growth over the next four quarters, and the regression at each origin uses all rows up to the last one. What is wrong?

- [ ] Four quarters are too far ahead for a regression. :: That is a matter of accuracy and not of a leak.
- [ ] The regression should use a rolling window of rows. :: A window that ends at the same row has the same trouble.
- [ ] Nothing: rows before the origin are always safe. :: A row is safe when its outcome was known, not when it began before the origin.
- [x] The last outcomes were not known yet. :: Growth over the four quarters after last quarter ends three quarters from now.
hint: On which day could the outcome of the last row have been written down?
explain: For a horizon of h, leave the last h − 1 outcomes out of the fit. They lie in the future of the origin.

=== skill | forecast.equal-accuracy | Testing equal accuracy
practice: Test the average difference in loss with a standard error that allows for its memory, and say how many lags you used.
diagnostic: the running sum of the differences in loss, and their autocorrelation
risk: a winner declared because one quarter, or one lucky pick, went the right way

--- v1
Two forecasts of next month's demand have mean squared errors of 90 and 100 over 48 months. What do you report?

- [ ] The first is better by 10 %. :: It was better by 10 % so far. Whether that is skill is the open question.
- [x] The difference of 10 with its standard error. :: It comes from the 48 monthly differences in loss, and it holds both the lead and its uncertainty.
- [ ] An F test on the ratio of the two mean squared errors. :: It needs independent errors. Two forecasts of the same month err together.
- [ ] Nothing: 48 months are too few for any test. :: They are few. The standard error will say so by itself.
hint: Put one number beside each month.
explain: Reduce the race to one difference a month, and it is a test on an average.

--- v2
The running sum of the differences in loss is flat for nine years and jumps in one month. The t statistic is 1.0. What does the picture add?

- [ ] That the leader is better, since the sum ends above zero. :: Where it ends is what the average already told you.
- [ ] That the month is an outlier and must be dropped. :: It happened. Report the result with it and without it.
- [x] That one month made the whole lead. :: Without it the two are level. The record holds about one piece of evidence.
- [ ] That the test should be one-sided. :: The side was not the question.
hint: What would the test say about the other nine years?
explain: A lead made in one single month has a t of about 1, however large it is. The running sum shows which month it was.

--- v3
"Adding the interest rate did not lower the forecast error, so the rate has no effect." The rate enters a model that is refitted on 40 quarters. What is wrong?

- [ ] The error should be measured by its absolute value. :: The choice of loss does not touch the argument.
- [ ] The models should have been tested at 1.645. :: The plain comparison of a model with one inside it almost never says yes, at any usual cut.
- [ ] Nothing: a true predictor always lowers the error. :: It does if its coefficient is known. Here it has to be estimated.
- [x] With 40 quarters a real effect can cost more than it brings. :: No gain in accuracy is not the same as no effect.
hint: What does the bigger model pay for its extra coefficient?
explain: Ask whether it matters with Clark and West's test. Ask whether it pays with the errors themselves.

=== skill | forecast.combination | Combining forecasts
practice: Put the plain average of all forecasts into every comparison, and depart from equal weights only with a long record.
diagnostic: how much the forecasters disagree, set against how much their skills differ
risk: weights that were learned from too few forecasts, or a crowd made of clones

--- v1
You have five forecasts of next year's sales and two years of quarterly results for each. How do you combine them?

- [x] Take the plain average, because eight quarters teach no weights. :: With equal weights there is nothing to learn, and nothing to get wrong.
- [ ] Take the one with the smallest error so far. :: Eight quarters say little about who is best, and you throw four opinions away.
- [ ] Regress the outcome on all five and use the coefficients. :: Five coefficients from eight quarters are mostly noise.
- [ ] Drop the two worst and average the other three. :: Eight quarters cannot tell who the two worst are.
hint: How many quarters would you need to learn four weights?
explain: Equal weights cost nothing to learn. Better ones must first be paid for with data.

--- v2
Ten forecasters have an average squared error of 25, and their forecasts have a variance of 1 around their mean. What is the squared error of the average forecast?

- [ ] 2.5 :: That would be so if their errors were independent, and they are not.
- [x] 24 :: The average misses by the typical squared error minus the disagreement.
- [ ] 25 :: That would be so only if all ten said the same.
- [ ] 26 :: Disagreement is taken off. It is never added.
hint: Typical error minus disagreement.
explain: 25 − 1 = 24. Ten forecasters who nearly agree are nearly one forecaster.

--- v3
"We improved the average by adding six variants of our best model." The error went up. What is the likely reason?

- [ ] An average gets worse with every member that is added. :: It gets better with members who err in their own way.
- [x] One opinion now has seven votes. :: The six variants err together with the model they come from. The weight moved from many views to one, and nothing new came in.
- [ ] The best model was not good enough. :: It was the best before the six variants came.
- [ ] The weights should have been estimated. :: With clones the weights are even harder to learn.
hint: Do the variants disagree with the model they come from?
explain: An average lives on disagreement. Clones bring none.

=== skill | forecast.distribution-scores | Scoring a distribution
practice: Hand over quantiles or draws, and judge them on all days with a proper score such as the CRPS.
diagnostic: the histogram of the quantiles at which the outcomes landed, by period, beside the average score
risk: a range that is right on average and wrong in every single period

--- v1
Two services forecast tomorrow's wind as a distribution. Which number do you put into the contract to decide who is better?

- [ ] The share of days inside their 90 % bands :: A service that sells the same wide band every day can hold exactly 90 %.
- [ ] The squared error of their means :: It ignores the range you are paying for.
- [ ] The width of their 90 % bands :: The narrowest band wins, true or not.
- [x] The average CRPS over all days :: It rewards a narrow range, but only as long as it is honest.
hint: Which number is best only for those who say what they believe?
explain: Coverage can be bought with vagueness and width with boldness. A proper score charges for both.

--- v2
A histogram of 500 landed quantiles is flat. The average CRPS is 2.1, and a rival with an equally flat histogram has 1.4. What do you conclude?

- [x] The rival knows more about each day, and both are honest on average. :: Same calibration, sharper forecasts, smaller score.
- [ ] One of the two histograms must be wrong. :: Many different forecasters can have flat histograms.
- [ ] The two are equally good, because both are calibrated. :: Calibration is a minimum and not the goal.
- [ ] The first should widen the bands. :: The spread is right on average. What is missing is knowledge and not width.
hint: Think of a forecaster who gives the same distribution every day of the year.
explain: A flat histogram says that the promise is kept on average. The score says how much was promised.

--- v3
"To see who handles crises, we compared the forecasters on the twenty worst days." What is wrong?

- [ ] Twenty days are too few to rank forecasters. :: With two thousand worst days the comparison would still be unfair.
- [ ] The worst days should be weighted by their loss. :: That is again a weight that depends on the outcome.
- [x] The days were chosen by their outcome. :: Then whoever always warns must win. The false alarms fall on the days that were left out.
- [ ] Nothing, if the score is proper. :: A proper score loses its honesty when the days are picked by what happened.
hint: What did the winner say on the other days?
explain: Judge on all days, and put the weight on thresholds that were fixed beforehand.

=== skill | forecast.conformal-bands | Conformal bands
practice: Take the width from the sorted sizes of past misses, and let the allowed share of misses fall after every miss.
diagnostic: coverage and width by period, and the number of endless bands
risk: a guarantee about the long run that is read as a promise about tomorrow

--- v1
You have the sizes of 199 past misses of a forecast whose method you do not know. How do you make a 90 % band for the next day?

- [ ] The mean of the sizes plus 1.64 standard deviations :: That needs a normal law that nobody promised.
- [ ] The largest size, to be safe :: That is a band for 99.5 %, and it is as wide as the worst day.
- [x] The 180th smallest of the sizes :: Ninety per cent of 200 places is 180.
- [ ] 1.96 times the median size :: No law connects the median with a 90 % band.
hint: The new miss has one of 200 places in the queue, all equally likely.
explain: Take k = 0.9 × (199 + 1) = 180. The promise holds for any method, as long as tomorrow is like the past.

--- v2
A conformal band that promises 80 % held 81 % of 1,000 days. In the last month it held 11 of 30. What do you look at?

- [ ] Nothing: 81 % over 1,000 days proves that it works. :: The total was earned before the world changed.
- [ ] The number of past misses, which must be too small. :: There are 1,000 of them. Most come from calmer days.
- [ ] Whether the forecast is unbiased over the 1,000 days. :: The question is what has changed in the last month.
- [x] Whether recent misses are larger than the old ones behind the band. :: Then tomorrow is no longer a draw from the same urn.
hint: What does the proof assume about the order of the misses?
explain: The plain band assumes that any order of the misses is equally likely. A month of large ones at the end says that it is not.

--- v3
"Our adaptive band is guaranteed to hold 90 %, so tomorrow's value lies inside with a chance of 90 %." What is wrong?

- [x] It promises a share of many days. :: It says nothing about tomorrow. It is arithmetic about the past turns of the dial.
- [ ] The guarantee needs normal errors. :: It needs no law at all.
- [ ] The guarantee needs independent days. :: The proof adds up the turns of the dial and never uses independence.
- [ ] Nothing: that is what a guarantee of 90 % means. :: For the plain band with exchangeable misses it would be. This band has given that up.
hint: Could bands that are endless nine times and then empty keep it?
explain: A long-run share can be kept with bands that are badly timed. Look at width and coverage by period as well.
