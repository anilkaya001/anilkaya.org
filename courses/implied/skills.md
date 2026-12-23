=== skill | implied.parity-forward | The forward inside the prices
practice: Read the discount factor and the forward from calls less puts before any volatility, and call what is missing a dividend or a rent.
diagnostic: the straight line of call less put against the strike: its slope, its zero, and whether the two agree with the calendar
risk: a rent, a dividend or a right to hurry taken for free money or for a forecast
after: financial.risk-backtesting, financial.volatility-clustering

--- v1
You must price a claim on a share for next June. You know its price today, the interest rate, and a full chain of European options for June. Where do you take the forward from?

- [ ] From today's price grown by the interest rate :: That leaves out the dividends and the rent until June.
- [ ] From the strike at which the call is at the money :: That is a point on a grid of strikes, chosen by the exchange.
- [x] From the zero of the line of call less put :: It holds interest, dividends and rent as the market pays them. Read it near the money.
- [ ] From the average target of the analysts for June :: A forward is a bill for holding the share, not a view on it.
hint: Which two prices make a share when they are put together?
explain: Call less put is the discount factor times forward less strike. The chain knows every cost of holding the share.

--- v2
In a chain with two months to live, every call shows a volatility nine points below the put at the same strike. What do you look at first?

- [x] At the forward that went into the formula :: One wrong forward splits all pairs in the same direction.
- [ ] At the demand for puts, which must be strong :: Demand lifts call and put of one strike together, because parity ties them.
- [ ] At the model, since Black's formula cannot price puts :: It prices both with one volatility if the forward is right.
- [ ] At the interest rate, which somebody must have left out :: That would push the calls above the puts, by four points for 4 % and two months.
hint: What do all the pairs have in common?
explain: Solve for the forward that closes the gap. Then ask what it says: a dividend, or a rent on the share.

--- v3
"The one-year forward read from American options lies 1.2 % below the price grown by interest, so the share costs 1.2 % a year to borrow." The reading was taken at the highest strike. What is wrong?

- [ ] One year is too short to measure a rent. :: A rent shows in options of any life.
- [ ] A forward cannot lie below the price grown by interest. :: Any dividend or rent puts it there.
- [ ] Nothing, if the bids and asks are close together. :: Narrow quotes measure the American price well. It is still an American price.
- [x] Deep American puts carry a right to hurry. :: There it looks like rent. Read again at a lower strike, and most of it is gone.
hint: Which of the two options is deep in the money there?
explain: Parity is an equation for European options. For American ones it is a corridor, and its width sits where an option is deep.

=== skill | implied.implied-volatility | Implied volatility as a unit
practice: Quote the volatility of the bid and of the ask, with strike, expiry and forward beside them, on the side out of the money.
diagnostic: the width of the quote in points of volatility, which is its width in dollars over the slope of the price
risk: a number with many decimals taken from an option that hardly depends on volatility

--- v1
You need the volatility at a strike 20 % below the forward. The call there is quoted at 21.10 to 21.90, the put at 0.55 to 0.60. Which one do you use?

- [ ] The call, as the larger price rounds better :: Nearly all of it is the share itself.
- [x] The put, as its narrow quote is all volatility :: Five cents of doubt against eighty.
- [ ] The average of the two volatilities, to be safe :: That mixes a clean reading with a blurred one.
- [ ] Neither, as only options at the money can be used :: They speak about the middle of the distribution, not about this strike.
hint: How much of 21.50 depends on volatility?
explain: Both options have the same volatility if the forward is right. Take the one that measures it better.

--- v2
A solver returns 4,370 for the volatility of a put far out of the money, priced at 0.15. What happened?

- [x] It started from a guess where the price hardly moves. :: The first guess was too low, and the slope in the denominator was nearly zero.
- [ ] The market expects a crash and pays any price. :: The price is 15 cents. Nobody pays much.
- [ ] The price breaks its lower bound, so anything can come out. :: Then no volatility exists at all, and a careful solver says so.
- [ ] The option is American, and the formula is not. :: That shifts a volatility by tenths of a point, not by thousands.
hint: What does Newton's method divide by?
explain: Start at the steepest point of the price curve. From there each step stops short of the answer.

--- v3
"The volatility is 23.847 %, computed to machine precision." The option costs 41.30, and 41.20 of that is the value of using it today. What is wrong?

- [ ] Volatility is always given with one decimal. :: A habit is not the reason.
- [ ] The solver must have used the wrong forward. :: Perhaps, but the sentence is wrong even with the right one.
- [ ] Nothing: machine precision is the best there is. :: It is the precision of the arithmetic, not of the price.
- [x] Of 41.30, only ten cents depend on volatility. :: An option as deep as this is quoted wider than that. The digits are exact and the number is unknown.
hint: What would one tick in the price do to the answer?
explain: Divide the width of the quote by the slope of the price. That is the error of a volatility, whatever the solver says.

=== skill | implied.density | The distribution in the prices
practice: Take chances of ranges out of a smile fitted inside the quotes, and name the strikes where the quotes end.
diagnostic: the same chance out of two families of curves; where they part, the quotes are silent
risk: a chance read from the volatility at one strike, or from butterflies of raw quotes

--- v1
You have thirty strikes of three-month options, quoted to the cent. You want the distribution they price. How do you begin?

- [ ] With the second differences of the raw call prices :: The rounding of a cent is as large as what you look for.
- [ ] With a lognormal law at the volatility at the money :: That keeps one number out of thirty and loses the skew.
- [x] With a smooth curve through the volatilities :: Weight it by the width of the quotes. Its prices can be differentiated without noise.
- [ ] With a moving average over the neighbouring call prices :: The prices run from tens of dollars to cents. An average bends them.
hint: On which scale is the truth nearly a straight line?
explain: Fit where the curve is simple, then go back to prices and differentiate. The errors average out in the fit.

--- v2
A call at 94 less a call at 96 costs 1.38, paid at expiry. What does that say?

- [ ] The market forecasts a rise with a chance of 69 %. :: It is a price and not a forecast, and nobody said where the price stands today.
- [x] Ending above 95 is priced at about 69 %. :: The pair pays 2 above 96 and nothing below 94.
- [ ] The density of the law at 95 is 1.38 %. :: A density needs three strikes. Two give a chance.
- [ ] The options are too dear, as no chance exceeds one. :: Divide by the distance between the strikes first.
hint: How much does the pair pay if the fund ends far above both strikes?
explain: Divide the cost by the largest payment, here 2. The slope of the price curve is a chance.

--- v3
"The priced chance of ending below 60 rose from 0.02 % to 0.04 %, so the fear of a crash has doubled." The lowest strike with a bid was 75 in both months. What is wrong?

- [x] Nobody quoted below 75, so the curve made both numbers. :: Another curve through the same quotes gives others.
- [ ] A chance as small as that cannot be measured at all. :: It can, where options are quoted. The question is where it comes from.
- [ ] The two months have different numbers of days. :: That changes a chance a little and does not double it.
- [ ] Nothing, if the curve passes inside every quote. :: Many curves do, and they part where the quotes end.
hint: Which price in the market carries this number?
explain: Beyond the last strike the answer belongs to the family of curves. Try a second family and see how far it moves.

=== skill | implied.smile-arbitrage | A curve that sells nothing for less than nothing
practice: Test every fitted smile for negative chances, and every pair of expiries for total variance that falls.
diagnostic: the lowest value of the density along the strikes, and the strike where it stands
risk: a curve that meets every quote and sells a butterfly for less than zero

--- v1
You need prices between the quoted strikes for a claim that pays only from 81 to 83. A spline meets every middle exactly. SVI misses them by up to a quarter of a quote's width. What do you do?

- [ ] Take the spline, because its error is zero :: Zero at the quotes. Between them it may promise negative chances.
- [ ] Take the average of both curves for this claim :: An average of a sound curve and a faulty one is not tested either.
- [ ] Take SVI, because it has only five numbers :: SVI can fail too, in the wings and where it bends sharply.
- [x] Take the one whose density is nowhere negative :: The claim lives between the quotes, where only this test looks. Compute the density of both.
hint: What can go wrong at a strike where nobody quotes?
explain: Passing near the quotes is one test, and a density without negative parts is another. A claim between two strikes needs the second.

--- v2
At the same strike over forward, the one-month volatility is 36 % and the three-month volatility 20 %. What do you make of it?

- [ ] A usual term structure after a shock. :: Volatility may fall with the expiry, but not as far as this.
- [x] The longer option is too cheap beside the shorter. :: Total variance falls from 0.0108 to 0.0100. Or one of the quotes is wrong.
- [ ] The market expects a great calm after the first month. :: Even perfect calm would leave the total where it was.
- [ ] Nothing, since different expiries cannot be compared. :: Their squares times the time can be.
hint: Multiply each squared volatility by its time.
explain: The spread of a price cannot shrink as time goes on. Before you call it free money, check the two quotes and the two forwards.

--- v3
"The fitted density dipped below zero between 87 and 88. It was set to zero there, and the report was finished." What is wrong?

- [ ] The report should have used a finer grid. :: A finer grid shows the same dip more sharply.
- [ ] The tails of the law now have too much weight. :: The tails did not change. The total and the mean did.
- [x] The chances of the law no longer add up to one. :: And the mean is no longer the forward. The curve has to change, not its symptom.
- [ ] Nothing: a dip between two strikes is harmless. :: It is a ticket that pays something and costs less than nothing.
hint: Which two sums must a law in the prices satisfy?
explain: The dip says that the smile between the quotes is wrong. Refit with a curve that cannot wiggle, and test again.

=== skill | implied.priced-chances | Priced chances and true chances
practice: Call a chance read from options a price, and put a frequency from a long record beside it before you call it a forecast.
diagnostic: the ratio of the priced chance to the share of times the event came true, at the same horizon
risk: a price for insurance reported as a belief about tomorrow

--- v1
Your firm wants "the market's chance of a recession year" from index puts. What do you hand in?

- [x] A price for that outcome, beside its frequency in records. :: Two numbers, two laws, and the reader sees the gap.
- [ ] The chance below the strike, called the market's forecast. :: It is chance times fear, and for bad years fear is large.
- [ ] The average of the priced chance and the historical one. :: Two different laws do not average into a third.
- [ ] Nothing, as options hold no information about bad years. :: They do. It is information about chance and fear together.
hint: What does a buyer of the put pay for?
explain: Prices know the product of chance and fear. Say so, and bring the frequency from somewhere else.

--- v2
At one year, options give a chance of 28 % to standing above 110. In long records that happened in 41 % of years. What do you make of it?

- [ ] The option market is too gloomy and will be proved wrong. :: Under the same prices this gap appears every year without anybody being wrong.
- [ ] The records are faulty: a price cannot be below a chance. :: It can, and for good years it usually is.
- [ ] The interest of a year explains the difference. :: Both numbers are for the same horizon and are paid at expiry.
- [x] A dollar in a good year is priced as worth less. :: The kernel is below one there.
hint: Where is a dollar worth less than a dollar?
explain: The chances under both laws sum to one. What is added to the bad years is taken from the good ones.

--- v3
"Tonight's options on forty strikes and six expiries give us 240 observations, enough to estimate the true chance of a crash." What is wrong?

- [ ] Forty strikes are too few; a hundred would do. :: A thousand would not do either.
- [x] Prices know the second law and nothing else. :: Any true chance fits all 240 with a kernel of its own.
- [ ] The six expiries overlap, which calls for a correction. :: True of forecasts, but no correction turns prices into frequencies.
- [ ] Nothing, if the bids and asks are close together. :: Tight quotes measure the prices well. They stay prices.
hint: Which quantity do all 240 numbers have in them?
explain: One evening says what risk costs. Only time says how often it comes.

=== skill | implied.variance-premium | The variance risk premium
practice: Compare the priced variance with the variance of the same days, say how many crashes the record holds, and show what one more would do.
diagnostic: the gain without the worst month, and the number of falls in the sample
risk: a Sharpe ratio measured on years in which the insured event did not happen

--- v1
You are to measure how dear one-month index options were from 2010 to 2020. What do you subtract from the squared index of the first day of a month?

- [ ] The realised variance of the month just past :: Those are other days. After a shock it makes dear options look cheap.
- [ ] The average of the squared index over the next month :: That compares a price with later prices, not with what came.
- [x] The realised variance of the month that follows :: It covers exactly the days that were priced, in the same squared points.
- [ ] The squared volatility of the option at the money :: That is another price, and it leaves the falls out.
hint: Which days did the buyer insure?
explain: A premium is the price less the average payment for the same days. Work in variance, because variance adds up.

--- v2
Selling variance for seven years gained 130 points a month, with a t statistic of 19. No daily loss in the record is above 3 %. What do you look at?

- [x] At the fall that the record does not hold :: The business is paid for exactly that.
- [ ] At the t statistic, which settles the matter :: It is computed from days that carry none of the risk.
- [ ] At the number of strikes that went into the index :: It moves the index by tenths of a point, not the conclusion.
- [ ] At the interest rate over the seven years :: It is small beside a gain of 130 points a month.
hint: For which day is the seller paid?
explain: In such a sample the standard error has not seen the event. Put it back with its own chance and cost.

--- v3
"The index rose from 17.5 to 18.0 overnight, so the market has become more afraid." The lowest strike with a bid was 90 yesterday and is 80 today. What is wrong?

- [ ] Half a point is within the rounding of the index. :: The index is computed far more finely than that.
- [x] More strikes were counted, which alone can lift it. :: The sum runs over the quoted strikes only.
- [ ] The index can rise only when the market falls. :: The two often move against each other, but nothing forces them to.
- [ ] Nothing, since the index measures fear by definition. :: It measures a sum of option prices, with whatever strikes are there.
hint: What is the sum taken over?
explain: Print the lowest and highest strike beside the index. In the lesson, cutting the strip at 90 moved it by half a point.

=== skill | implied.dealer-hedging | The hedged seller
practice: Compare the volatility of the days with the volatility an option was sold for, and set aside the days a hedge cannot follow.
diagnostic: the break-even move of a day, which is the volatility over sixteen
risk: a result called safe because no fall stands in the record

--- v1
A bank has sold three-month options on a share at 32 % and hedges them every evening. The share has drifted up by 20 % in quiet steps of 1 % a day. How did the bank do?

- [ ] It lost, because it owes calls on a share that rose. :: The hedge holds the shares. The rise itself costs nothing.
- [ ] It neither gained nor lost, because it was hedged. :: A hedged seller earns theta and pays for the squared moves.
- [ ] That depends on whether more calls or puts were sold. :: Calls and puts at one strike have the same gamma.
- [x] It gained, because each move stayed below 2 %. :: That is the break-even of a day. Theta came in, and the bill was small.
hint: Which move did the options charge for?
explain: Direction leaves the result through the hedge. What stays is theta against the squared move of each day.

--- v2
Hedgers are long a large number of options at a strike of 50 that expire tonight. The share stands at 50.40 at noon. What do their trades do?

- [x] They sell when it rises and buy when it falls. :: They lean against the move without meaning to, and steady it.
- [ ] They push the share away from 50 in either direction. :: That is what hedgers who are short would do.
- [ ] They buy until the share stands well above 50. :: They have no wish for a price. They only keep the hedge.
- [ ] They do nothing more, because the options expire tonight. :: On the last day gamma is largest at the strike.
hint: A long option gains delta when the share rises. What must its hedge do?
explain: Long gamma leans and short gamma chases. The strength is the push times the gamma, and near a strike it peaks at expiry.

--- v3
"Selling index options and hedging them daily has gained in 82 % of months, with a small spread. The hedge removes the risk." What is wrong?

- [ ] A gain in 82 % of months is too good to be true. :: It is what the lesson finds, in a market with a known truth.
- [ ] The hedge should be renewed every hour, not every day. :: That removes some noise. It does not catch a fall overnight.
- [x] The hedge removes small moves and leaves the rare fall. :: One such month costs what fifteen average months bring.
- [ ] Nothing, if the record covers more than ten years. :: Ten years may hold two falls, or none.
hint: For which moves was the hedge built?
explain: Taylor's formula holds for small steps. Ask what a fall costs and how many the record contains.

=== skill | implied.trade-signs | What a signed trade says
practice: Say which convention gives a trade its side and the dealers their sign, and how wrong it may be before the conclusion turns.
diagnostic: the share of wrong signs at which the answer changes sign, and the flow against the next interval, not the same one
risk: a person, a motive or a position read into a record that names nobody

--- v1
You are asked for "the dealers' gamma in Forest tonight". You have open interest by strike, prices and quotes. What do you deliver?

- [ ] Gamma times open interest, called the dealers' gamma. :: That is its largest possible size, without a sign.
- [x] Calls less puts, with the rule and what turns it. :: The reader sees the assumption and its weight.
- [ ] Calls less puts, called the dealers' gamma. :: The sign comes from a rule, and the words hide it.
- [ ] Nothing at all, since nobody knows the positions of dealers. :: The size by strike is known and worth showing.
hint: Which part of the figure is measured, and which is assumed?
explain: Size is public and sign is a convention. Print the convention, and how little it takes to overturn it.

--- v2
Net flow in calls, signed by the quote rule, moves with the share in the same minute with a correlation of 0.8. With the next minute the correlation is 0.0. What do you conclude?

- [ ] Buyers of options move the share within the minute. :: Then the true signs would show it too. Old quotes give the same picture.
- [ ] Buyers of options react to the share within the minute. :: Possible, but tossed coins look the same.
- [ ] The flow is useless and should be thrown away. :: Better signs or fresher quotes may still save it.
- [x] Nothing about cause, as the next minute shows nothing. :: Errors that lean with the price make such a picture alone.
hint: What does the quote rule compare the price of the trade with?
explain: A sign from an old quote contains the move since that quote. Check the age of the quotes before you explain the correlation.

--- v3
"Three thousand puts printed at the ask, so smart money is betting on a fall." What is wrong?

- [x] The print shows a hurry, and neither person nor motive. :: The buyers may own the shares and be insuring them.
- [ ] Three thousand contracts are too few to matter. :: The number is not what is wrong.
- [ ] Prints at the ask are sales, not purchases. :: The one who pays the ask buys.
- [ ] Only calls can be used for bets on the price. :: Puts serve just as well.
hint: Which words of the sentence are in the record?
explain: Side and size are there. Skill, motive and what else they hold are not. The buyers of puts may be the largest owners of the share.

=== skill | implied.signal-testing | What a signal must survive
practice: Ask of a signal which record it used, how many were tried, how fast it changes and what its trades cost.
diagnostic: the correlation needed to break even, beside the correlation that was found
risk: a t statistic from the years of the search, before costs, called a forecast

--- v1
Two signals have the same correlation of 0.02 with next week's returns. Of the first nothing is left after a week, of the second 90 %. Shares move by 5 % a week, and a dollar traded costs 15 basis points. Which one do you trade?

- [ ] The first, because it brings something new every week :: Each piece of news has to be paid for with a whole new portfolio.
- [ ] Both, because their correlation with returns is the same :: The gain is the same. The bill is not.
- [x] The second, because it has to trade far less each week :: It needs a correlation of 0.011 to break even, and the first 0.034.
- [ ] Neither, because 0.02 is too small to be real :: On hundreds of shares such a correlation can be measured and can earn.
hint: How many dollars does each of them trade in a week?
explain: Skill must beat 1.13 times cost over spread, times the root of the share that is lost each week.

--- v2
A search over 500 signals ends with a best t statistic of 3.5. What do you make of it?

- [x] Pure chance does that in one search of five. :: Five hundred tries at 1 in 2,150 each.
- [ ] It is significant, since 3.5 is far above 1.96. :: That limit is for one signal chosen in advance.
- [ ] It must be false, because 500 signals were tried. :: One of them may be true. This number cannot show it.
- [ ] It is significant if the others are below 1.96. :: By chance some 25 of them should be above it.
hint: What does the best of 500 useless signals look like?
explain: Judge the best of a search against the best of a search without truth. Then test it on years that nobody has seen.

--- v3
"For this share the flow was right in 31 of 52 weeks. The signal works for this name." What is wrong?

- [ ] Weeks are too long, and days should be used. :: Days would give more tosses of the same coin.
- [x] A coin does as well in one year of ten. :: One name and one year cannot separate the two.
- [ ] Only 60 % of the weeks were right, which is little. :: 60 % would be excellent, if it were known to be the truth.
- [ ] The weeks around a report should be left out. :: Perhaps, but that is not what makes the sentence wrong.
hint: What would a coin have done?
explain: A signal as good as real ones needs a hundred years on one name. Its place is a table of hundreds of names.

=== skill | implied.signal-rent | The bill behind a forecast
practice: Take the rent of a share out of its forward before you call a gap between volatilities a signal, and charge it to every short position.
diagnostic: the part of the profit that comes from short positions in shares that are dear to borrow
risk: a profit that belongs to whoever lent the share

--- v1
In your data the volatility of calls less that of puts foretells returns. What do you do first?

- [ ] Sell short the shares whose calls look cheapest :: First ask what it costs to borrow exactly those.
- [ ] Add the gap to a model with forty other signals :: Then the bill hides in a larger sum.
- [ ] Test it again with robust standard errors :: They measure the noise in the result, not its owner.
- [x] Compute it again with the forward of each pair :: What was rent is gone, and what is left may be a signal.
hint: Which cost of holding a share does the textbook forward leave out?
explain: With the wrong forward every share that is dear to borrow shows cheap calls. Remove the rent, then look.

--- v2
A share pays no dividend. With the textbook forward its three-month calls stand 5 points of volatility below the puts at the money. Which rent does that suggest?

- [ ] 20 % a year :: That would open a gap of 25 points.
- [ ] 5 % a year :: Points of volatility are not per cent of rent.
- [x] 4 % a year :: Five points over 1.25.
- [ ] 1.25 % a year :: That divides by four. The rule divides by the root of 2π times the time.
hint: The gap is the root of 2πT times the rent.
explain: The root of 2π × 0.25 is 1.25. A rent of 4 % then makes 5 points.

--- v3
"Long minus short earned 0.8 % a month. Nine tenths of it came from the dearer half of the short side, where borrowing costs 40 % a year. The signal is strong." What is wrong?

- [ ] A profit from short positions does not count. :: It does, if you can have the shares and pay for them.
- [ ] Nobody lends a share for forty per cent a year. :: It happens in shares that everybody wants to sell short.
- [x] The lenders take twice what these shares brought. :: Half a dollar short in them costs 1.7 % a month, and they brought 0.7.
- [ ] Nothing, if the result holds in every year. :: The rent was due in every year too.
hint: What is 40 % a year for one month, on half a dollar?
explain: Charge the fee to the dollars that are short. A forecast that lives in the dearest shares usually belongs to their owners.
