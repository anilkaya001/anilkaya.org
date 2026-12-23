=== skill | financial.returns | Returns
after: mle.model-comparison, forecast.rolling-evaluation, gmm.gmm-variance
practice: Add log returns over time, average simple returns across holdings, and say how many years stand behind an average.
diagnostic: the spread of a column, which gives its unit away, and the last month of every share that vanished
risk: an average return that nobody earned, printed as a growth rate

--- v1
You have the log returns of 40 shares for March, and you want the return of a portfolio that held them in equal parts. What do you do?

- [ ] Average the 40 log returns, which are better behaved :: The average log tells how a typical single share fared. The portfolio did better.
- [ ] Add the 40 log returns, because logs add up :: Over time they do. Across shares they do not.
- [x] Turn each into a simple return, then average :: A portfolio earns the weighted average of simple returns.
- [ ] Average them, and add half the variance of the 40 numbers :: That comes close when returns are small. The exact way costs one line.
hint: One share doubles, the other loses half. What did the pair earn?
explain: 100 dollars in each become 200 and 50, a gain of 25 %. The average of the two logs is zero.

--- v2
A fund sheet over ten years: average return 12 % a year, which is 252 times the average day, and a volatility of 40 %. Roughly what did 100 dollars become?

- [x] About 150 dollars :: Half the variance is 8 points. A growth of 4 % a year for ten years gives 149.
- [ ] About 220 dollars :: That is 100 plus ten times 12, without any compounding and without the swings.
- [ ] About 310 dollars :: That would be the end of a fund that made 12 % every single year.
- [ ] Less than 100 dollars :: The toll of the swings is 8 points a year here, and the average is 12.
hint: Half the variance: 0.40 squared, divided by two.
explain: Growth is the average less half the variance. The more a fund swings, the further its average runs ahead of its money.

--- v3
"We estimate the average yearly return of a share from three years of minute prices, 295,000 of them. So the error is tiny." What is wrong?

- [ ] Minute prices hop between buying and selling, which harms every estimate. :: It harms the volatility. The average hardly notices.
- [ ] The returns of single minutes are far from normal. :: With so many of them that hardly matters.
- [ ] Nothing is wrong: the error falls with the number of returns. :: More data of the same three years say nothing new about the average.
- [x] Three years stay three years, because all prices in between cancel. :: An average return uses only the first price and the last.
hint: Add up all the log returns of the minutes. What is left?
explain: The error of a yearly average is the yearly volatility over the root of the years. With a volatility of 30 %, three years leave 17 points.

=== skill | financial.volatility-clustering | Wild days in company
practice: Ask about the direction and about the size of a return apart, and judge the direction with an error that allows for wild days in company.
diagnostic: correlations of absolute returns over many weeks, beside those of the returns
risk: a pattern in returns that is only a band drawn too narrow

--- v1
Over 2,000 days the correlation of a return with the next one is 0.055. The usual 5 % band is ±0.044. What do you do before you call returns predictable?

- [ ] Nothing more, as 0.055 lies outside the band :: Outside a band for days that have nothing to do with each other. Wild days keep company.
- [x] Compute the error from the products of neighbouring returns :: Two wild neighbours make one huge product. For Google the honest band is 1.4 times as wide.
- [ ] Look at the last 200 days only, where the market is the same :: That makes the band three times as wide, and it answers another question.
- [ ] Square the returns first, and test them again :: Then you ask about their size and not about their direction.
hint: How much can one pair of wild neighbours move the estimate?
explain: The usual band is one over the root of n for independent days. With volatility in clusters it rings far too often.

--- v2
Correlations with the past, 20 lags. Returns: between −0.04 and 0.05, with an honest band of ±0.06. Absolute returns: 0.22 at the first lag, 0.11 at the twentieth. What do you read?

- [ ] The returns are independent, as their correlations show. :: Then their sizes would be independent too.
- [ ] The market can be beaten, because something in it is predictable. :: Knowing the size of a move does not tell you which side to take.
- [ ] The absolute returns have a trend and must be differenced. :: A correlation of 0.22 that fades is a memory and not a trend.
- [x] The direction has no memory, and the size has one. :: Two questions, two answers. The size remembers for weeks.
hint: What would absolute returns show if days had nothing to do with each other?
explain: No correlation is a statement about products of returns. Independence is one about everything, sizes included.

--- v3
"The kurtosis is 9, so we draw every day independently from a law with fat tails. The histogram fits perfectly." What does the model miss?

- [x] The company of wild days :: Independent draws scatter them over the calendar. In markets, one bad day is followed by others.
- [ ] An even higher kurtosis, as tails tend to be fatter than one thinks :: The histogram fits. That is not where it fails.
- [ ] The average return, which the fat tails hide :: It is tiny beside the spread, and no histogram hides it.
- [ ] Nothing that matters for risk: the tails are right :: They are right for one day. A bad week consists of several.
hint: What does the model say about the day after the worst day?
explain: A histogram forgets the order of the days. Risk over a week or a month lives in that order.

=== skill | financial.garch | GARCH
practice: Fit the level, the surprise and the belief, and report the half-life with its range and with the fits of both halves of the record.
diagnostic: the squares of the returns divided by their volatility, which should have no memory left
risk: a level that moved once, reported as storms that last for months

--- v1
A GARCH on ten years of daily returns has a half-life of 200 days. In the middle of the record the exchange changed its rules, and the spread doubled for good. What do you do before you plan with the 200 days?

- [ ] Plan with them, as they have the highest likelihood :: Among models that know one level only. This market had two.
- [ ] Add more lags until the half-life comes down :: More lags describe the same long storm with more numbers.
- [ ] Drop the wildest days, and fit the model again :: Then the storms are gone, and the step in the level is still there.
- [x] Fit the years before and after the change apart :: A step in the level looks like one long storm to a model that has no steps.
hint: How does a model with one level explain a wild half?
explain: The doubled spread has to be explained somehow. Without a second level it goes into the memory.

--- v2
A package prints ω = 0.04, α = 0.08 and β = 0.90 for returns in per cent. What do you read?

- [ ] Long-run volatility 0.04 % a day, and storms that end within days :: ω is only the pull towards the level. How long a storm lasts depends on α plus β.
- [x] Long-run volatility 1.4 % a day, and a half-life of 34 days :: 0.04/0.02 is 2, and its root is 1.4. The logs give 34.
- [ ] Long-run volatility 2 % a day, and a half-life of 34 days :: 2 is the variance. The volatility is its root.
- [ ] No long-run level at all, because β is nearly one :: What counts is the sum, and 0.98 is below one.
hint: At the level nothing changes. Put the same variance on both sides.
explain: The level is ω over one minus the sum, the half-life is ln ½ over the log of the sum. Do both in your head before you trust a printout.

--- v3
"Volatility is 4 % today, so over the next year of 252 days it will be 4 % times the root of 252, which is 63 %." The long-run level is 1.5 %, the half-life 20 days. What is wrong?

- [ ] The root of time holds only for normal returns. :: Variances of uncorrelated returns add up whatever the law.
- [ ] A year has 365 days, so the number is too low. :: Markets move on trading days.
- [x] Today's storm is stretched over the whole year. :: Most of the year will be near the level, and the year comes to 31 %.
- [ ] Nothing is wrong: volatility clusters, and it lasts. :: It clusters for weeks here, not for a year.
hint: How much of today's excess is left after 60 days?
explain: Add up the expected variances day by day. The excess is worth about a month of storm, and the other eleven months are calm.

=== skill | financial.value-at-risk | Value at risk
practice: Draw the line for a stated horizon and level from returns scaled by today's volatility, and record when it is crossed.
diagnostic: the crossings by number and by date, beside the number promised
risk: a line drawn from past days as they were, which sleeps while the market changes

--- v1
Tomorrow morning you owe a one-day 99 % line. For ten days the market has been twice as wild as in the 240 days before. What do you do?

- [x] Take the 99 % point of returns scaled to today's volatility :: Divide each return by the volatility of its day, and multiply by today's. The year gives the shape, and the last days give the size.
- [ ] Take the 99 % point of the last 250 days as they were :: Ten wild days lift it by 8 %. The market asks for 100 %.
- [ ] Take 2.33 times the standard deviation of the past year :: That assumes a normal law and a market like last year's.
- [ ] Take the worst loss of the last ten days, which are like tomorrow :: Ten days cannot show what happens once in a hundred.
hint: Which days look like tomorrow, once their scale is set right?
explain: Returns divided by their volatility are nearly alike, so all 250 can speak. Today's volatility then brings them to the size of this market.

--- v2
A 99 % line was crossed three times in 250 days, on the Monday, the Tuesday and the Wednesday of one week. What do you read?

- [ ] All is well: 2.5 crossings were promised, and three came. :: The number is fine. The dates are not.
- [ ] The true rate is 1.2 %, so the line is a little too low. :: Three days say almost nothing about the second digit of a rate.
- [x] The line does not follow the market. :: Three in a row is the trace of a line that slept.
- [ ] The line stands too far out, and ties up too much capital. :: Then it would have been crossed less often, not more often in one week.
hint: If the line is honest, what does Monday's crossing say about Tuesday?
explain: An honest line makes every crossing a surprise, even on the day after one. Look at the dates before you look at the count.

--- v3
"Our one-day 99 % value at risk is two million, so we cannot lose more than two million in a day." What is wrong?

- [ ] The level: at 99.9 % the sentence would be right. :: No level turns a line into a limit.
- [x] The line will be crossed two or three times a year. :: And it says nothing about how much more is lost then.
- [ ] The horizon: over ten days one can lose more than that. :: True. But the sentence is already wrong for one day.
- [ ] Nothing, as long as the model behind the number is right. :: A right model promises that the line will be crossed.
hint: On how many days a year will the loss lie beyond the line?
explain: The line is where the bad days begin. For how far they go, ask for the expected shortfall.

=== skill | financial.expected-shortfall | Expected shortfall
practice: Report the average of the worst days beside their line, and judge the two together by one score.
diagnostic: the average loss on the days beyond the line, beside the promised one
risk: two desks with the same line, one of which loses many times more beyond it

--- v1
Two funds report the same line: one million, one day, 99 %. One of them earns its money by insuring others against crashes. How do you compare their risk?

- [ ] It is the same, as their lines show. :: A line says where the worst days begin. It does not say how far they go.
- [ ] Compare their standard deviations over the last ten years. :: The insurer is calm on almost every day, and the calm days rule this number.
- [ ] Compare their lines at 95 %, where there are more days. :: That moves the line closer to the quiet days, where the two funds look even more alike.
- [x] Compare the average loss over their worst days. :: Over the worst one per cent of days. It counts a rare giant with its full size.
hint: Which number looks beyond the line?
explain: The insurer's losses are rare and huge. Only an average over the days beyond the line has to count them in full.

--- v2
A report states a 99 % line of 3.0 % and a shortfall of 3.4 %. In 500 days the line was crossed five times, and those days lost 5.1 % on average. What do you read?

- [ ] The report was right: five crossings were promised. :: The number of bad days was right. Their depth was not.
- [x] The line may stand well, and the law beyond it is too thin. :: A shortfall 15 % beyond the line is what a normal law gives.
- [ ] The line is too low, and should be moved out to 5.1 %. :: Then it would have been crossed more than five times.
- [ ] Nothing, because five days are far too few to judge a depth. :: Under the promised law an average of 4.2 in five such days is rarer than one in a thousand.
hint: Which of the two numbers speaks about depth?
explain: Count and depth are two promises. This report kept the first and broke the second, as normal laws do in markets.

--- v3
"Three desks forecast their shortfall, each beyond a line of its own. We ranked them by the squared distance between the forecast and the losses beyond the line." What is wrong?

- [x] It is unfair, because each desk chose its own days. :: A desk that moves its line changes the days that count.
- [ ] Squares give too much weight to the worst day, so take absolute distances. :: Another distance on the same days does not cure it.
- [ ] There are too few days beyond a line to rank anybody. :: More days would repeat the mistake more precisely.
- [ ] Nothing, as a mean is ranked by the squared distance. :: That holds when the days are the same for everybody.
hint: Who decides which days enter the ranking?
explain: Score the line and the shortfall as a pair, over all days. Then moving the line away from the truth costs points.

=== skill | financial.factor-models | Factors and alpha
practice: Regress excess returns on the factors an investor can buy cheaply, and call only the intercept skill.
diagnostic: the intercept before and after each factor joins, and after costs
risk: the pay for a known exposure, sold as alpha

--- v1
Each month you relate the returns of 300 companies to their size. Small companies tend to do well or badly all in the same months. How do you get an honest error for the average slope?

- [ ] One regression on all rows, with its ordinary errors :: It believes that 300 companies in one month are 300 pieces of news.
- [ ] One regression on all rows, with errors clustered by company :: That guards against the memory of a company. The trouble here is the shared month.
- [x] One slope a month, and the spread of these slopes :: Divided by the root of the number of months. A shared month then counts once.
- [ ] One t statistic a month, and the average of these :: The average of many small t statistics hides a premium that is there.
hint: If all small companies rise together in May, how much did May teach you?
explain: What moves together is one piece of news. The slope of a month carries it, however many companies there are.

--- v2
Against the market, a fund's alpha is 0.40 % a month (t = 2.6). A momentum factor joins with a slope of 0.8, and alpha is 0.05 % (t = 0.4). What do you read?

- [x] The fund earned what its momentum shares pay. :: Seven eighths of the alpha was an exposure that can be bought.
- [ ] The fund had skill at first, and has lost it since. :: These are the same months. Only the regression has changed.
- [ ] The two factors are too much alike, so the second regression says nothing. :: That would inflate the error. Here the alpha itself went away.
- [ ] The first alpha counts, because it is the significant one. :: It is significant against one factor. The question is what remains against all of them.
hint: Same returns, one more column. What did the new column take over?
explain: Alpha is what the factors in the regression do not explain. Leave one out, and its pay looks like skill.

--- v3
"We regressed the fund's raw returns on the market's raw returns. The intercept of 0.2 % a month is its alpha." Bills paid 0.4 % a month, and the fund's beta is 0.5. What happened?

- [ ] Nothing: the intercept of a regression on the market is alpha. :: Of a regression in *excess* returns.
- [x] The alpha is zero, because the intercept is half of the bill rate. :: 0.4 times one minus 0.5 is 0.2.
- [ ] Beta has lost the bill rate, and is wrong by half. :: The slope hardly changes, because the bill rate hardly moves.
- [ ] The intercept must still be multiplied by twelve. :: That changes the unit and not the mistake.
hint: Half of such a fund could sit in bills. What would that half earn?
explain: Subtract the bill rate on both sides. Otherwise every cautious fund looks skilled when interest rates are high.

=== skill | financial.risk-backtesting | Backtests and their luck
practice: Print the number of tries beside every backtest, and judge the best one against the best that luck would give.
diagnostic: how often the best of as many tries without skill does as well, and the returns since the rule was fixed
risk: the winner of a search, judged as if it had been the only try

--- v1
You tried 50 rules on eight years of monthly returns. The best has a yearly Sharpe ratio of 0.9. What do you do before you show it?

- [ ] Report its t statistic of 2.5, which is clear at 5 % :: For a rule tried alone. The best of 50 without skill reaches 2.2 in half of all worlds.
- [ ] Try fifty more, to make sure that it is the best :: Every further try raises the bar and adds no evidence.
- [ ] Leave out the two worst years, when the market was different :: That is try number 51, and a hidden one.
- [x] Print the number of tries, and 0.78 beside the 0.9 :: That is the median best of fifty rules without skill. Luck does as well as 0.9 in one case of four.
hint: What would the best of fifty coin tossers show after eight years?
explain: A search has a bar of its own. Name the number of tries, and put the bar beside the result.

--- v2
A rule was chosen on the years 1990 to 2010, with t = 3.4. From 2011 to 2020 it earned t = 0.3. What is the simplest reading?

- [ ] The rule worked until 2010, and stopped working in 2011. :: Possible, but it needs a reason. The search explains it without one.
- [ ] Ten years are too short to say anything about a rule. :: With the ratio of the first years, t would be about 2.3 by now.
- [x] Much of the 3.4 was the luck of the choice. :: Only the later years had no part in it.
- [ ] On average t is 1.9, so there is something left. :: One of the two numbers was picked for being large. Do not average it with an honest one.
hint: Which of the two periods had a part in choosing the rule?
explain: Returns before the choice are part of the search. Returns after it are evidence.

--- v3
"We tried 100 rules on the first half of the data and checked all of them on the second. The best there has t = 2.5, out of sample." What is wrong?

- [ ] The two halves should have been drawn at random. :: Then the neighbours of every test day would sit in the training half.
- [x] The second half is not unseen, because it chose the winner. :: The best of 100 without skill reaches 2.5 in about half of all worlds.
- [ ] Half of the data is too much for a test; a fifth is enough. :: The share does not matter here. The number of rules that looked does.
- [ ] Nothing: the second half was not used to build the rules. :: It was used to choose one.
hint: How many rules looked at the second half?
explain: The second half may be asked once, by one rule. After a hundred questions it is a first half too.

=== skill | financial.realised-variance | Realised variance
practice: Add squared returns over pieces of the day fine enough to be precise and coarse enough to miss the hop between buying and selling.
diagnostic: the signature: realised volatility drawn against the time between two looks
risk: a one-second number that measures the gap between buying and selling instead of the day

--- v1
You have one-second prices of a share that trades with a gap of two cents, and you want yesterday's volatility. Which sum do you take?

- [x] Squared five-minute returns, averaged over all grids :: One grid starts at each second. Five minutes keep the hop small, and the averaging uses every price.
- [ ] All 23,400 squared one-second returns, because more data are better :: Each look adds the squared hop between the two prices. The sum measures the gap.
- [ ] The squared return from close to close, which is right on average :: It is, with a typical error of 141 %.
- [ ] The variance of the one-second returns, times 23,400 :: That is the second answer again, written differently.
hint: How often does the hop between buying and selling enter your sum?
explain: Fewer looks cost chance error, more looks cost hops. Averaged five-minute sums pay little of either.

--- v2
A signature plot falls from 4.1 % at one second to 1.3 % at five minutes, and stays there up to half an hour. What do you read off?

- [ ] The volatility fell during the day, from 4.1 to 1.3 %. :: The horizontal axis is the time between looks, not the time of day.
- [ ] The volatility lies somewhere between 1.3 and 4.1 %. :: The left end is not another estimate of the same thing.
- [ ] The five-minute number is too low, and leaves out most prices. :: Leaving out prices adds chance error. It does not pull the number down.
- [x] The volatility is about 1.3 %, because the curve is flat there. :: Where it is flat, the length of a piece no longer matters. The left end shows hops.
hint: Which part of the curve does not care how often you look?
explain: A true variance adds up to the same total however you cut the day. The flat part does, the left end does not.

--- v3
"Realised variance was ten times higher on the day of the announcement, so we expect wild trading for weeks." What is missing?

- [ ] A longer sample, with more days of announcements :: It would help. But one question about this day comes first.
- [x] Whether one leap made the variance, or the whole day :: Set it beside bipower variation. A leap need not come back tomorrow.
- [ ] The conversion of the number to a whole year :: That is a change of units.
- [ ] Nothing, as wild days are followed by more wild days :: The part made of leaps lasts much less long than the rest.
hint: Multiply neighbouring returns instead of squaring them.
explain: Squares cannot tell a storm from a leap, and neighbours can. Only the storm is likely to go on.

=== skill | financial.volatility-forecasts | Forecasting volatility and judging it
practice: Judge variance forecasts by QLIKE against realised variance, beside cheap rivals, and test the difference.
diagnostic: the average forecast next to the average of what came, before any loss
risk: a winner by absolute error that forecasts half of the truth

--- v1
You compare two variance forecasts, and only daily closing prices are at hand. How do you rank them?

- [ ] By the average absolute distance to the squared return :: Its best answer lies far below the true variance, so the lower forecast wins.
- [ ] By the R² of the squared return on each forecast :: R² does not see a forecast that is twice too high.
- [x] By QLIKE against the squared return, with a test :: It stays fair when the stand-in is noisy but right on average. Squared error would do as well.
- [ ] Not at all: the true variance is never seen :: It need not be seen. Its stand-in has the right mean.
hint: Which loss needs no more than the mean of the stand-in?
explain: The stand-in is noisy, so it may enter the loss only as a straight line. QLIKE and squared error have that form.

--- v2
A GARCH forecast explains 6 % of the variation of squared daily returns. A colleague calls it useless. What do you show?

- [x] The same forecast against five-minute realised variance :: With a precise ruler the same numbers may explain most of the variation.
- [ ] A model with more lags, which explains 7 % :: It answers the wrong complaint.
- [ ] The t statistics of its parameters, which are all above 3 :: Significant parameters do not show that the forecasts are good.
- [ ] The R² of a perfect forecast, which would be 100 % :: Against squared returns even a perfect forecast stays below one third.
hint: How much would the true variance itself explain?
explain: Squared returns are a poor ruler. Change the ruler before you change the model.

--- v3
"Our forecast beats the fading average in QLIKE, 0.337 against 0.345, over 524 days. It is therefore the better model." What is wrong?

- [ ] QLIKE is not a fair loss when the true variance is unseen. :: It is fair with any stand-in that is right on average.
- [ ] A fading average is not a model, so there was no contest. :: It is a forecast, and a hard one to beat.
- [ ] Nothing: the lower loss wins the contest. :: On these days it did. The claim is about the days to come.
- [x] The gap has a standard error, and it is the larger one. :: The t statistic is 0.6. Two years do not settle the contest.
hint: Would the ranking be the same on the next 524 days?
explain: Losses are averages over days, and averages come with an error. Report the gap with its t statistic.

=== skill | financial.extreme-values | The tail beyond the line
practice: Fit the generalised Pareto law to the days beyond a high line, and report the interval of the extreme loss beside it.
diagnostic: the estimated shape drawn against the line, with the number of days beyond it
risk: a law fitted to ordinary days that promises what no day out there has confirmed

--- v1
You have 1,000 daily losses and must state the loss that one day in 1,000 exceeds. What do you do?

- [ ] Take the largest loss in the record, which is one in 1,000 :: It is one draw. The next thousand days have a largest loss of their own.
- [x] Fit the days beyond a high line, and print the interval :: The bad days speak for the bad days, and the interval shows how little they know.
- [ ] Take the mean plus 3.09 spreads, as the tables say :: That is the answer of a normal law, whose tail nobody checked out there.
- [ ] Scale the loss of one day in 100 by the root of ten :: That root belongs to sums of days, not to rarer days.
hint: Which days hold news about the worst ones?
explain: The theorem says which family the excesses follow. The data say which member, and the interval says how surely.

--- v2
The shape estimate is 0.31 with the line at the worst 5 %, 0.29 at 7 %, 0.28 at 10 % and 0.05 at 30 %. Which line do you choose?

- [ ] The worst 30 %, which uses the most days :: The estimate has walked off. Ordinary days vote there.
- [ ] The worst 5 %, as the theorem asks for a high line :: It holds there, but 10 % says the same with twice the days.
- [ ] The one that has the smallest standard error of the shape :: That is always the lowest line, bias included.
- [x] One between 5 and 10 %, because the estimate is steady there :: The law beyond the line has set in, and the days are still enough.
hint: Look for the stretch where moving the line changes nothing.
explain: A low line brings bias and a high one brings noise. The steady stretch between them is the evidence.

--- v3
"By our tail fit, a loss of 11 % comes once in 74 years, so we need not plan for it." What is wrong?

- [ ] A normal law would have given the safer answer. :: It would have said hundreds of thousands of years.
- [ ] The losses should have been fitted with an exponential law. :: That is the member with shape zero, and the same trouble remains.
- [x] The interval of that number starts at a few years. :: The point estimate is the least of what a tail fit says.
- [ ] 74 years is less than a lifetime, so it has to be planned for. :: True, and beside the point. The number itself is soft.
hint: How many bad days stood behind the estimate?
explain: Eighty-five days cannot tell 74 years from 5. Plan for the interval, not for its middle.

=== skill | financial.tail-dependence | Worst days in common
practice: Look at the corner of the ranks and at the slope, and not only at the correlation.
diagnostic: the share of one asset's worst days that are also worst days of the other, beside a normal pair with the same correlation
risk: a correlation from calm days that is used as protection in a storm

--- v1
Two funds have a correlation of 0.3 over ten years. A client asks how well they protect each other in a crash. What do you compute?

- [ ] The correlation again, over the last two years only :: It is still an average over mostly ordinary days.
- [ ] The correlation on the days when the first fund fell sharply :: Choosing the falls changes the number even if the link is constant.
- [ ] The spread of a mix that holds half of each fund :: It answers a question about ordinary days.
- [x] How many of their worst days the two have in common :: That is the corner, which the correlation does not show.
hint: The client asks about a corner, and a correlation is an average.
explain: Count common worst days, print the counts, and compare them with a normal pair of the same correlation.

--- v2
Between 2005 and 2008 the correlation of two markets rose from 0.45 to 0.75. The spread of the first went from 1.0 to 2.25 % a day. The slope of the second on the first is 0.6 in both years. What do you conclude?

- [x] The first market shook harder, and the link stayed as it was. :: More movement in the first market lifts the correlation by arithmetic.
- [ ] The link between the two markets became stronger between 2005 and 2008. :: The slope is the link, and it did not move.
- [ ] The second market has lost the news of its own. :: With the same own news, a first market 2.25 times as wild gives just this 0.75.
- [ ] Nothing, as correlations of two periods can never be compared. :: They can, once you know whose variance has changed.
hint: The squared correlation is a share of variance. Which part grew?
explain: Explained over unexplained variance is the odds of the squared correlation. Those odds grow with the variance of the first market.

--- v3
"Our model uses a normal copula with the correlations of last year, so joint losses are covered." What is wrong?

- [ ] Correlations from a single year are too noisy to be used. :: They are noisy, but exact ones would leave the main fault in place.
- [x] They are not, because the corner of a normal copula is empty. :: Joint extremes fade out in the tail, for any correlation below one.
- [ ] A copula can describe returns, and it cannot describe losses. :: It describes ranks, whatever they are ranks of.
- [ ] The margins should have been taken as normal as well. :: That would add a second fault.
hint: What does a normal copula say about the worst day in ten thousand?
explain: Shares have volatility in common, and that puts mass into the corner. Use a copula that has one, or stress the portfolio directly.
