import { MEASURES, histogram, moveOver, pct, said, shareBelow } from "./flows-ask-kit.js";

const def = (title, what, how, names = [], o = {}) => Object.freeze({ title, what, how, names: Object.freeze(names), col: null, year: null, h: null, ask: null, all: null, ...o });
const IN = Object.freeze({ 1: "one session", 5: "five sessions", 10: "ten sessions", 21: "21 sessions" });
const moveDef = (h, names = []) => def("Implied move, " + h + (h === 1 ? " session" : " sessions"), "The move options price over " + IN[h] + ", either way.", "One standard deviation: stored volatility times the root of " + h + " over 252.", ["implied, " + h + (h === 1 ? " session" : " sessions"), "one deviation, " + h + (h === 1 ? " session" : " sessions"), h + "d move", ...names], { col: "iv30", h, ask: "What is the expected move for {t} over " + h + (h === 1 ? " session?" : " sessions?"), all: "Which names have the largest implied move?" });

const DOING = "How is {t} doing?", RICH = "Is {t} vol rich?", GAMMA = "Where is dealer gamma for {t}?", SMILE = "What does the {t} smile look like?", FLOW = "What is unusual in {t}?", TODAY = "What is unusual today?", TAKERS = "Are takers buying or selling today?", TIDE = "How is the tide today?", LEAD = "Which sectors lead today?";

export const DEFS = Object.freeze({
  px: def("Price", "The name's last price on the feed.", "Live in the regular session, the official close outside it.", ["price", "last", "last price", "last print", "close", "session close", "spot"], { ask: DOING }),
  chg: def("Day change", "The last price against the previous session's close.", "A simple percentage, before any dividend.", ["day", "day change", "change on the day"], { col: "chg", ask: DOING, all: "What moved beyond its typical day?" }),
  sig: def("Typical day", "The size of an ordinary daily move for this name.", "The median absolute log return of 252 sessions, scaled to a deviation.", ["typical day", "typical daily move"], { col: "sig", ask: DOING, all: "Which names have the largest typical day?" }),
  spanMove: def("Change over the days asked", "How far the price moved over the days in the question.", "The last price or close against the close before the first day.", ["change over the days asked"], { ask: "How is {t} doing?", all: "What moved beyond its typical day?" }),
  days: def("Move in typical days", "The day's move counted in the name's own typical days.", "The log return divided by the size of its typical day.", ["move, in typical days", "typical days", "move in typical days"], { ask: DOING, all: "What moved beyond its typical day?" }),
  ivdays: def("Move in IV-days", "The day's move counted in the daily moves options had priced.", "Day change over the prior close's 30-day implied volatility for one day.", ["iv-days", "in iv-days", "move, in iv-days", "implied days"], { ask: RICH, all: "What moved beyond its typical day?" }),
  rare: def("How often", "How often this name moved at least as far in the past year.", "Counted on its own daily closes, never taken from a model.", ["how often", "this name's last year", "rarity"], { ask: DOING, all: "What moved beyond its typical day?" }),
  range52: def("Place in the 52-week range", "How far the price sits from the year's low towards its high.", "0% is the year's low and 100% its high.", ["52-week range", "52w", "52 weeks", "of the way to the high", "position in the 52-week range"], { ask: DOING }),
  mcap: def("Market value", "What all the company's shares are worth together.", "Shares outstanding times the price, as the feed reports it.", ["market value", "market cap", "mkt cap"], { col: "mcap", ask: DOING, all: "Which names have the largest market value?" }),
  rvol: def("Relative volume", "Shares traded against the name's own ordinary day.", "The session's volume over its 30-day average; 1 is ordinary.", ["relative volume", "rel vol", "rvol"], { col: "rvol", ask: DOING, all: "Which names have the highest relative volume?" }),
  rsi: def("RSI", "How one-sided the last 14 sessions were, from 0 to 100.", "Average gain over average gain plus average loss.", ["rsi", "rsi 14"], { col: "rsi", ask: DOING, all: "Which names have the highest RSI?" }),

  iv30: def("30-day implied volatility", "The yearly volatility options price for the next 30 days.", "The feed interpolates it across expiries to a fixed 30 days.", ["30-day implied", "iv 30d", "iv, 30 days", "30-day iv", "iv30", "30-day implied volatility", "implied volatility"], { col: "iv30", year: "ivp", ask: RICH, all: "Which names have the highest implied volatility?" }),
  ivp: def("IV percentile", "The share of the past year's days with a lower implied volatility.", "Today's 30-day reading ranked against its own daily history.", ["iv percentile", "iv pct", "percentile of its year"], { col: "ivp", ask: RICH, all: "Which names have the highest IV percentile?" }),
  ivrank: def("IV rank", "Where implied volatility sits between its one-year low and high.", "0 is the low and 100 the high; one old spike holds it down.", ["iv rank", "1y iv rank", "ivr", "iv rank median"], { ask: RICH, all: "Which names have the highest IV percentile?" }),
  ivmed: def("Median implied volatility", "The middle 30-day implied volatility of the screened names.", "Half of the names sit above it and half below.", ["iv 30d median", "median iv", "iv 30d, every name"], { all: "Which names have the highest implied volatility?" }),
  rv: def("Realised volatility", "How much the price has moved over the past month, as a yearly rate.", "The deviation of daily log returns, times the root of 252.", ["realised, 21 sessions", "realised volatility", "realized volatility", "realised", "rv", "rv 21d", "rv 20d", "rv 30d"], { col: "rv20", ask: RICH, all: "Which names have the highest realised volatility?" }),
  vrp: def("Implied less realised", "What options price less what the stock has delivered.", "30-day implied volatility less a month's realised, in volatility points.", ["implied less realised", "vrp", "iv - rv", "over realised", "vs realised"], { col: "vrp", ask: RICH, all: "Which names have the richest volatility?" }),
  model: def("The site's model volatility", "The site's own estimate of volatility over the next 30 days.", "Fitted each night to the name's own daily returns.", ["site's model, 30 days", "site's model", "real world"], { ask: RICH }),
  term: def("Term slope", "Whether near options cost more volatility than later ones.", "30-day over 90-day implied volatility, less one; above zero is inverted.", ["term", "term slope", "30/90"], { col: "ts", ask: RICH, all: "Which names have an inverted term structure?" }),
  skew: def("25-delta skew", "How much dearer downside options are than upside options.", "25-delta put volatility less 25-delta call volatility, in points.", ["skew", "25\u0394 put less call", "25-delta skew"], { ask: SMILE }),
  fly: def("25-delta wings", "How much dearer the two wings are than the forward strike.", "The average of the 25-delta volatilities less the one at the money.", ["25\u0394 wings less at the money", "wings", "butterfly"], { ask: SMILE }),
  atm: def("At-the-money volatility", "Implied volatility at a strike level with the forward price.", "Read from the curve fitted to that expiry's quotes.", ["at the money", "atm", "atm iv"], { ask: SMILE }),
  dIv1d: def("One-day IV change", "How far 30-day implied volatility moved in a day.", "Close to close, in volatility points.", ["one-day iv change", "iv change", "iv 1d"], { col: "dIv1d", ask: RICH, all: "Which names had the largest implied volatility change?" }),
  dIv1w: def("One-week IV change", "How far 30-day implied volatility moved in a week.", "Close to close, in volatility points.", ["one-week iv change", "iv 1w"], { col: "dIv1w", ask: RICH, all: "Which names had the largest implied volatility change this week?" }),
  move1: moveDef(1, ["implied day"]),
  move5: moveDef(5),
  move10: moveDef(10),
  move21: moveDef(21),
  vrpP: def("Implied less realised, ranked", "Where the name's gap of implied over realised ranks tonight.", "0 to 100: the share of screened names with a smaller gap.", ["vrp rank"], { ask: RICH, all: "Which names have the richest volatility?" }),
  corr: def("Implied correlation", "How closely options price the index's members to move together.", "Backed out of the index's volatility and its members' volatilities.", ["correlation", "implied correlation"], {}),
  disp: def("Dispersion", "How much more volatility members carry than their index.", "The members' weighted implied volatility less the index's, in points.", ["dispersion"], {}),

  tideHour: def("Last hour of the tide", "How far the tide moved over the last hour read.", "The last reading less the one an hour before it.", ["last hour read", "last hour"], { all: TIDE }),
  tide: def("Market tide", "Net call premium less net put premium, across listed options.", "Ask-side premium adds and bid-side premium subtracts, through the session.", ["net tide", "market tide", "net", "tide"], { all: TIDE }),
  capTide: def("Cap-weighted tide", "Each name's premium tilt, averaged by market value.", "A name's tilt is its net premium over all its premium.", ["cap-weighted tide", "cap-weighted"], { all: TIDE }),
  netCalls: def("Net call premium", "Call premium on the ask side less call premium on the bid side.", "Summed by the feed over the session's trades.", ["net calls", "calls"], { all: TIDE }),
  netPuts: def("Net put premium", "Put premium on the ask side less put premium on the bid side.", "Summed by the feed over the session's trades.", ["net puts", "puts"], { all: TIDE }),
  odte: def("0DTE net premium", "The part of the tide in options that expire today.", "Net calls less net puts, for that expiry alone.", ["0dte", "0dte net"], { all: TODAY }),
  odteShare: def("0DTE share", "How much of the session's premium sits in options expiring today.", "Their premium over the premium of every expiry.", ["0dte share"], { all: TODAY }),
  bias: def("Flow bias", "How one-sided the market's net premium is, by dollars.", "Net premium over the sum of each name's absolute net premium.", ["flow bias", "by dollars"], { all: TIDE }),
  breadth: def("Breadth", "How many screened names were net bought against net sold.", "Each name counts once, whatever its size.", ["breadth", "bought", "sold", "level", "share bought"], { all: "What moved beyond its typical day?" }),
  tiltAll: def("Breadth tilt", "Names net bought less names net sold, over names measured.", "Plus 1 is every name bought and minus 1 every name sold.", ["by names"], { all: TIDE }),
  pc: def("Put to call volume", "Put contracts traded for each call contract.", "From the feed's daily totals; 1 is level.", ["put/call", "p/c", "p/c contracts", "put to call", "put to call volume", "puts per call"], { all: TODAY }),
  pcPrem: def("Put to call premium", "Put premium traded for each dollar of call premium.", "Over the session's trades; 1 is level.", ["p/c premium", "put to call premium", "put $ per call $"], { all: TODAY }),
  prem: def("Net premium", "The name's net call premium less its net put premium.", "Ask-side premium adds and bid-side premium subtracts.", ["net premium", "net prem", "net prem.", "own net", "net by name"], { ask: FLOW, all: TODAY }),
  tilt: def("Flow tilt", "How one-sided the name's option premium was.", "Net call less net put premium, over all its premium.", ["flow tilt", "tilt"], { col: "tilt", ask: FLOW, all: "Which names have the most bullish flow?" }),
  delta: def("Net delta", "The shares of stock the day's option flow stands for.", "Each trade's delta, signed by the side that crossed the spread.", ["net delta"], { ask: FLOW, all: TODAY }),
  dDelta: def("Flow delta", "The stock the day's option flow stands for, against volume.", "Its net delta over the day's share volume.", ["flow delta"], { col: "dDelta", ask: FLOW, all: "Which names have the largest flow delta?" }),
  nope: def("NOPE", "Net option delta against the stock's own volume.", "Call delta less put delta traded, over shares traded.", ["nope"], { ask: FLOW }),
  agg: def("Aggressor", "Contracts traded on the ask side less those on the bid side.", "Calls less puts, over the strikes of the chain.", ["aggressor"], { ask: FLOW }),
  askShare: def("Ask side", "How much of the sided premium traded on the ask side.", "Premium between the quotes has no side and is left out.", ["ask side", "ask share", "ask-side share"], { ask: FLOW, all: TAKERS }),
  bought: def("Ask side premium", "Premium of the trades on the ask side.", "A buyer crossed the spread to trade them.", ["bought, ask side", "paid by takers"], { all: TAKERS }),
  bidSide: def("Bid side", "Premium of the trades on the bid side.", "A seller crossed the spread to trade them.", ["bid side", "sold, bid side", "received by takers"], { all: TAKERS }),
  noSide: def("Side unknown", "Premium the feed could not place on either side.", "Trades between the quotes, spreads and crosses.", ["side unknown", "with no side"], { all: TAKERS }),
  bull: def("Bullish less bearish", "Premium leaning up less premium leaning down.", "Calls bought and puts sold count as bullish, by convention.", ["bullish less bearish", "net lean"], { ask: FLOW, all: TODAY }),
  flagged: def("Flagged windows", "Bursts of trading in one contract that the feed picked out.", "A window's premium is the sum over its trades.", ["flagged windows", "alerts", "windows"], { ask: FLOW, all: TODAY }),
  callsAsk: def("Calls, ask side", "Call premium that traded on the ask side.", "Read as calls bought, over the flagged windows held.", ["calls, ask side"], { all: TAKERS }),
  callsBid: def("Calls, bid side", "Call premium that traded on the bid side.", "Read as calls sold, over the flagged windows held.", ["calls, bid side"], { all: TAKERS }),
  putsAsk: def("Puts, ask side", "Put premium that traded on the ask side.", "Read as puts bought, over the flagged windows held.", ["puts, ask side"], { all: TAKERS }),
  putsBid: def("Puts, bid side", "Put premium that traded on the bid side.", "Read as puts sold, over the flagged windows held.", ["puts, bid side"], { all: TAKERS }),
  held: def("Premium in held windows", "Premium summed over the flagged windows the site holds.", "It holds the largest ones, so this is not the market's total.", ["premium in these", "held premium", "flagged"], { all: TODAY }),
  callShare: def("Share in calls", "How much of the held premium sits in calls.", "Call premium over all premium in the windows held.", ["in calls"], { all: TODAY }),
  gross: def("Premium traded", "All the option premium traded, whichever side it was on.", "Calls and puts together, over the trades the page counts.", ["premium traded", "gross premium", "premium"], { all: TODAY }),
  sectorNet: def("Premium by sector", "Net option premium of every name in the sector, summed.", "Net call premium less net put premium, by the site's sectors.", ["all 11 sectors"], { all: LEAD }),
  sector: def("Sector lean", "How one-sided the options on the sector's fund were.", "The fund's net premium over all of its premium.", ["sector lean", "lean", "sector tides"], { all: LEAD }),
  fundTide: def("Fund tide", "Net option premium in this fund over the session.", "Net call premium less net put premium.", ["spy net", "qqq net", "iwm net", "dia net", "options net"], { ask: FLOW }),

  gex: def("Dealer gamma", "The stock dealers trade to stay hedged after a 1% move.", "On the feed's convention: dealers hold long calls and short puts.", ["dealer \u03b3", "dealer gamma", "dealer gamma per 1%", "all expiries, per 1%", "dealer gamma, all expiries", "\u03b3", "short \u03b3"], { ask: GAMMA, all: "Which names have the most dealer gamma?" }),
  gexNear: def("Dealer gamma, nearest expiries", "The part of dealer gamma in the nearest expiries alone.", "The sum of the bars drawn, on the feed's convention.", ["nearest expiry, per 1%", "nearest 8, per 1%"], { ask: GAMMA }),
  gexPeak: def("Largest gamma strike", "The strike with the most dealer gamma in the expiries drawn.", "By size, long or short, per 1% move.", ["largest of these strikes"], { ask: GAMMA }),
  gexAdv: def("Dealer gamma, relative", "Dealer gamma per 1% move, against the stock's own trading.", "Its dollars over average daily dollar volume, on the feed's convention.", ["dealer gamma over volume"], { col: "gexAdv", ask: GAMMA, all: "Which names have the most dealer gamma?" }),
  flip: def("Gamma flip", "The price at which dealer gamma changes sign.", "Above it hedging leans against moves; below it hedging follows them.", ["flip", "gamma flip"], { ask: GAMMA }),
  callWall: def("Call wall", "The strike that holds the most call gamma.", "Read from open interest across the listed expiries.", ["call wall"], { ask: GAMMA }),
  putWall: def("Put wall", "The strike that holds the most put gamma.", "Read from open interest across the listed expiries.", ["put wall"], { ask: GAMMA }),
  pain: def("Max pain", "The price at which expiring options pay their holders least.", "Summed over the open interest of the near expiry.", ["max pain"], { ask: GAMMA }),
  charm: def("Overnight hedge", "Stock dealers trade by tomorrow if nothing else changes.", "Options lose delta as time passes; this is that change in dollars.", ["overnight"], { ask: GAMMA }),
  vanna: def("Hedge after a volatility move", "Stock dealers trade if volatility rises by one deviation.", "The book's vanna times an ordinary change in volatility.", ["vol +1 sd"], { ask: GAMMA }),
  gammaSd: def("Hedge after a price move", "Stock dealers trade if the price rises by one deviation.", "The book's gamma times an ordinary daily move.", ["spot +1 sd"], { ask: GAMMA }),

  si: def("Short interest", "Shares sold short as a share of the float.", "Settled twice a month, so it can be two weeks old.", ["short interest", "short float", "float short", "si"], { col: "si", ask: "What is {t}'s short interest?", all: "Which names have the highest short interest?" }),
  siP: def("Short interest, ranked", "Where the name's short interest ranks tonight.", "0 to 100: the share of screened names with less sold short.", ["si rank", "short int."], { ask: "What is {t}'s short interest?", all: "Which names have the highest short interest?" }),
  svol: def("Short volume share", "How much of the last five sessions' volume was sold short.", "Its z compares that share with the sixty sessions before.", ["short vol", "short volume", "short volume share"], { ask: "What is {t}'s short interest?", all: "Which names have the highest short interest?" }),
  borrow: def("Borrow fee", "The yearly cost of borrowing the stock to sell it short.", "The feed's latest quoted fee.", ["borrow", "borrow fee"], { ask: "What is {t}'s short interest?" }),
  ins3m: def("Insider net buying", "Insiders' open-market buys less their sells.", "Over three months, against shares outstanding.", ["insider net buying", "insiders 90d", "insiders"], { col: "ins3m", ask: DOING, all: "Where are insiders buying?" }),
  rating: def("Analyst ratings", "How the firms that cover the name rate it now.", "Each firm's latest rating inside 90 days counts once.", [], { ask: DOING }),
  report: def("Next report", "The next date the company is due to report.", "The calendar's date, estimated until the company confirms it.", ["next report", "in sessions", "report, ses."], { ask: DOING, all: "Who reports this week?" }),
  erImplied: def("Implied report move", "The move options price for the report alone.", "The extra variance of the expiry that spans it.", ["implied report move"], { ask: RICH, all: "Who reports this week?" }),
  erq: def("Report moves over implied", "How past report moves compare with what options had priced.", "The median ratio; above 1, the stock moved more than priced.", ["report moves over implied", "beat"], { col: "erq", ask: DOING, all: "Who reports this week?" }),

  score: def("Score", "How strongly the options inputs lean, from \u2212100 to +100.", "Ranked against every scored name, with sector and size taken out.", ["score", "options score", "median score"], { ask: DOING, all: TODAY }),
  family: def("Input group", "One group of the inputs behind the score, on its own.", "Flow, positioning and path are signed; volatility and quality are not.", [], { ask: DOING }),
  agr: def("Agreement", "How far the inputs behind a score point the same way.", "It also counts how much was measured and how long flow persisted.", ["conviction", "conv", "cnv", "agreement", "agr"], { ask: DOING }),
  cleared: def("Cleared", "Names whose score is past the dead band on this side.", "Names inside the band reach neither board.", ["cleared", "scored"], { all: TODAY }),
  fresh: def("New to this side", "Names on this board that were not on the last one.", "Compared with the previous session's board.", ["new"], { all: TODAY }),
  band: def("Distance to the band", "How far the score sits from joining a board.", "In score points, from the nearer edge of the dead band.", ["to band"], { ask: DOING }),

  odds: def("Market-implied chance", "The chance options price for finishing past a price.", "Read from the slope of the expiry's fitted curve, not a forecast.", ["market-implied", "implied chance", "options price", "the fitted curve"], { ask: "Chance {t} finishes higher?" }),
  oddsModel: def("The site's model chance", "The chance the site's own model gives the same finish.", "Its paths follow the name's own returns, not option prices.", ["model-implied", "site's model chance"], { ask: "Chance {t} finishes higher?" }),
  touch: def("Chance of touching", "The chance the price reaches a level before the date.", "Solved along the same curves, so it is never below finishing there.", ["touches it on the way", "never touches it"], { ask: "Chance {t} touches its call wall?" }),
  quotes: def("What the quotes allow", "The range of chances the listed quotes allow, buying or selling.", "From call and put spreads at their bid and ask.", ["quotes allow"], { ask: "Chance {t} finishes higher?" }),
  quote: def("Bid and ask", "The prices at which the contract was quoted, for one share.", "Read about twenty minutes before the close.", ["bid and ask"], { ask: SMILE }),
  even: def("Breakeven", "The price at expiry where the option's cost is earned back.", "The strike plus its price for a call, less it for a put.", ["breakeven"], { ask: "Chance {t} finishes higher?" }),
  pastSd: def("Past reports, one deviation", "How far its reports moved the stock, as one standard deviation.", "The root mean square of up to twelve, less an ordinary session.", ["past reports, one deviation"], { ask: "What is the expected move for {t}'s report?", all: "Who reports this week?" }),
  pastMove: def("Past report moves", "How far the stock moved in the session after its reports.", "The median size, up or down, on its own closes.", ["median past move"], { ask: "What is the expected move for {t}'s report?", all: "Who reports this week?" }),
  middle: def("The middle of the finishes", "The prices that hold the asked share of the finishes options price.", "Equal chances are left out below and above.", ["middle range", "central range"], { ask: "Chance {t} finishes higher?" }),
  half: def("Half fall inside", "The middle half of the prices options point to at expiry.", "A quarter sits below it and a quarter above.", ["half fall inside", "half finish inside"], { ask: "Chance {t} finishes higher?" }),
  rho: def("Rank correlation", "How closely two names move together beyond the market.", "Spearman's correlation of daily moves, the market's part removed.", ["rank correlation", "mean correlation", "correlation beyond the market"], { ask: "What moves with {t}?" }),
  pairR: def("Correlation of daily moves", "How closely two names' daily moves lined up, from \u22121 to 1.", "Pearson's correlation of their log returns on common sessions.", ["correlation of daily moves", "correlation of two names"], { ask: "What moves with {t}?" }),
  betaTo: def("Beta to another name", "How far one name moved for a 1% move in the other.", "Slope of one name's daily returns on the other's.", ["beta to another name", "beta to"], { ask: "What moves with {t}?" }),
  beta: def("Beta", "How far the name moves for a 1% move in the market.", "Slope of its daily returns on the market fund's, over 126 sessions.", ["beta", "beta to the market"], { ask: "What moves with {t}?" }),
  beta2: def("Moves the market explains", "How much of the name's daily moves the market accounts for.", "The R squared of its returns on the market fund's.", ["moves the market explains"], { ask: "What moves with {t}?" }),
  gap: def("Gap from its norm", "How far a fund stands from its usual place against the others.", "Its relative log price less its own slow average.", ["gap from its own norm", "gap"], { ask: DOING }),
  ratio: def("Premium \u00f7 collateral", "What the sale pays for each dollar of collateral.", "The bid of one contract over the cash or stock it ties up.", ["premium \u00f7 collateral", "ratio"], { ask: RICH }),
  win: def("Win % (implied)", "The chance options price for the sale to end in profit.", "Read from the expiry's fitted curve, not a forecast.", ["win % (implied)", "win %", "win"], { ask: "Chance {t} finishes higher?" }),
});

const tidy = (s) => String(s || "").toLowerCase().replace(/[\u2212\u2013\u2014]/g, "-").replace(/\u2019/g, "'").replace(/\s+/g, " ").replace(/[\s:\u00b7.]+$/g, "").trim();
const BY_NAME = new Map(Object.entries(DEFS).flatMap(([k, d]) => d.names.map((n) => [tidy(n), k])));

const term = (title, what, how, names, see = null, o = {}) => def(title, what, how, names, { see, ...o });

export const TERMS = Object.freeze({
  gammaT: term("Gamma", "How fast an option's delta changes as the price moves.", "Highest near the strike and near expiry.", ["gamma"], "gex", { ask: GAMMA }),
  deltaT: term("Delta", "How much an option's price moves for one dollar in the stock.", "Between 0 and 1 for a call, 0 and minus 1 for a put.", ["delta"], "delta", { ask: SMILE }),
  vegaT: term("Vega", "How much an option's price moves for one volatility point.", "Larger for later expiries and for strikes near the price.", ["vega"], "iv30", { ask: RICH }),
  thetaT: term("Theta", "How much an option loses in a day if nothing else moves.", "It grows as expiry nears, most at the money.", ["theta", "time decay", "decay"], "iv30", { ask: RICH }),
  vannaT: term("Vanna", "How an option's delta changes when volatility moves.", "It makes dealers trade stock as volatility falls or rises.", ["vanna"], "vanna", { ask: GAMMA }),
  charmT: term("Charm", "How an option's delta changes as a day passes.", "It makes dealers trade stock overnight with the price unchanged.", ["charm", "delta decay"], "charm", { ask: GAMMA }),
  smileT: term("Volatility smile", "Implied volatility drawn across the strikes of one expiry.", "It bends up where options cost more than one volatility allows.", ["smile", "volatility smile", "vol smile", "surface", "volatility surface"], "skew", { ask: SMILE }),
  moveT: term("Implied move", "The move options price over a stated horizon, either way.", "One standard deviation: about two thirds of outcomes fall inside it.", ["implied move", "expected move", "implied range", "expected range"], "move5", { ask: "What is the expected move for {t} over 5 sessions?" }),
  zeroT: term("0DTE", "An option that expires today.", "Only hours of time value are left in its premium.", ["0dte", "zero dte", "zero day options", "0 dte"], null, { all: TODAY }),
  oiT: term("Open interest", "Contracts that are open, counted once a day.", "The exchange posts it each morning for the day before.", ["open interest", "oi"], null, { ask: GAMMA }),
  sweepT: term("Sweep", "One order filled across several exchanges at once.", "It pays for speed, so it is read as urgency.", ["sweep", "sweeps", "intermarket sweep"], null, { ask: FLOW, all: TODAY }),
  wallT: term("Gamma wall", "A strike that holds much more gamma than its neighbours.", "The call wall usually sits above the price, the put wall below it.", ["wall", "walls", "gamma wall", "gamma walls"], "callWall", { ask: GAMMA }),
  contangoT: term("Contango", "Later options cost more volatility than near ones.", "The usual order; the reverse is called backwardation.", ["contango"], "term", { ask: RICH }),
  backwardT: term("Backwardation", "Near options cost more volatility than later ones.", "Trouble is priced into the days just ahead; the usual order is contango.", ["backwardation", "inverted term structure"], "term", { ask: RICH, all: "Which names have an inverted term structure?" }),
  impliedT: term("Implied volatility", "The volatility that makes a model's price match the option's.", "It is quoted as a yearly rate, one standard deviation.", ["implied volatility", "implied vol", "iv", "vol", "volatility"], "iv30", { ask: RICH }),
});

export const defOf = (k) => (Object.hasOwn(DEFS, k) ? DEFS[k] : Object.hasOwn(TERMS, k) ? TERMS[k] : null);

const WORDS = Object.freeze({ "dealer gamma": "gex", gex: "gex", "gamma exposure": "gex", "gamma flip": "flip", "zero gamma": "flip", "max pain": "pain", "call wall": "callWall", "put wall": "putWall", "flow tilt": "tilt", "market tide": "tide", tide: "tide", "iv rank": "ivrank", "iv percentile": "ivp", skew: "skew", butterfly: "fly", "risk reversal": "skew", "short interest": "si", "borrow fee": "borrow", rsi: "rsi", nope: "nope", "typical day": "sig", "typical move": "sig", "typical days": "days", "iv days": "ivdays", "iv-days": "ivdays", "realised volatility": "rv", "realized volatility": "rv", "realised vol": "rv", "realized vol": "rv", "volatility risk premium": "vrp", vrp: "vrp", "put call ratio": "pc", "put/call ratio": "pc", "put to call": "pc", "put call": "pc", "relative volume": "rvol", breadth: "breadth", "flow bias": "bias", agreement: "agr", "ask side": "askShare", "bid side": "bidSide", "flagged window": "flagged", "flagged windows": "flagged", score: "score", "net delta": "delta", "flow delta": "dDelta", "implied correlation": "corr", dispersion: "disp", "breakeven": "even", "break even": "even", "market cap": "mcap", "market value": "mcap", "rank correlation": "rho", "cap weighted tide": "capTide", "cap-weighted tide": "capTide", "net premium": "prem", "at the money": "atm", atm: "atm", "0dte share": "odteShare", "0dte net": "odte", "net 0dte": "odte", "median iv": "ivmed", "market iv": "ivmed", "market volatility": "ivmed", "p/c ratio": "pc", "p/c": "pc", "put/call": "pc", pcr: "pc", ivr: "ivrank", ivp: "ivp", "historical volatility": "rv", "historical vol": "rv", hv: "rv", realised: "rv", realized: "rv", correlation: "rho", "52 week range": "range52", "52-week range": "range52", "short volume": "svol", "insider buying": "ins3m", "net flow": "prem", "market breadth": "breadth", "touch probability": "touch", "probability of touching": "touch", "term structure": "term", "site's model": "model", "gamma peak": "gexPeak", "largest strike": "gexPeak", spread: "quote" });
const plainOf = (text) => tidy(text).replace(/[?!"\u201c\u201d,]/g, " ").replace(/\s+/g, " ").trim();
const PHRASES = [...new Map([...Object.entries(DEFS).map(([k, d]) => [plainOf(d.title), k]), ...Object.entries(TERMS).flatMap(([k, d]) => d.names.map((n) => [n, k])), ...Object.entries(WORDS)])].sort((a, b) => b[0].length - a[0].length).map(([n, k]) => [new RegExp("(?:^|[^a-z0-9])(" + n.replace(/[.*+?^${}()|[\]\\/]/g, "\\$&") + "s?)(?![a-z0-9])"), k]);

const RANKED = /\b(?:highest|lowest|most|least|top|best|worst|biggest|largest|smallest|richest|cheapest)\b/;
export function keyOfWords(text) {
  const own = plainOf(text);
  for (const [re, key] of own ? PHRASES : []) { const m = re.exec(own); if (m) return RANKED.test(own.replace(m[1], " ")) ? null : { key, title: defOf(key).title, words: m[1].split(" ") }; }
  return null;
}

export const COLUMN_KEYS = Object.freeze({ s: "score", cnv: "agr", px: "px", netPrem: "prem", hm: "move10", g: "gex", ivr: "ivrank", vrpP: "vrpP", siP: "siP", band: "band", rvol: "rvol", pcr: "pc", w52: "range52", strip: "score" });

export const PLACES = Object.freeze([
  ["#hmTideV", "tide"], ["#hmTideCw", "capTide"], [".hm-prem", "prem"], [".hm-conv", "agr"], [".hm-score", "score"], [".hm-chg", "chg"], [".hm-qpx", "px"], [".hm-mpx-v", "px"], [".hm-qiv", "iv30"], [".hm-qd", "ivdays"], [".hm-cell-v", "sector"], ["#ccBullSub, #ccBearSub", "cleared"],
  ["#hmKpiBreadth .hm-kpi-v", "breadth"], [".hx-mt-v", "px"], [".hx-mt-c", "chg"], [".hx-vol-h .hx-m2", "iv30"], ["#ftPxV, #ftLast", "px"], [".ftg-card[data-card=\"signal\"] .ftg-f", "score"], [".ftg-fv, .lx-fam-v", "family"], [".fin-recl", "rating"],
].map((x) => Object.freeze(x)));

const on = (...pages) => pages.map((p) => '[data-flows-page="' + p + '"]').join(", "), nets = Object.fromEntries(["mon", "tue", "wed", "thu", "fri"].map((d) => [d + " net", "prem"]));
export const LOCAL = Object.freeze([
  [".nb-tags", { "calls, ask side": "callsAsk", "calls, bid side": "callsBid", "puts, ask side": "putsAsk", "puts, bid side": "putsBid", "*": "held" }],
  [".ln-strip", { "implied 30d": "iv30", "realised 21d": "rv", premium: "prem", "dealer \u03b3 1%": "gex", "dealer \u03b3 /1%": "gex", "dealer \u03b3 / 1%": "gex", "put/call lots": "pc" }],
  [".ftg-card[data-card=\"earnings\"]", { typical: "pastMove", priced: "erImplied" }],
  [".mk-sec", { "net tide": "sectorNet" }],
  [on("overview"), { iv: "iv30" }],
  [on("long", "short", "watch"), { ...nets, implied: "move10", today: "prem", "in its year": "range52", "of its premium": "tilt", run: null }],
  [on("market"), { "30 days": "iv30", implied: "iv30", "in its year": "ivp", iv: "ivmed" }],
  [on("moves"), { "latest flow": "prem" }],
  [on("events"), { priced: "erImplied", implied: "erImplied", median: "pastMove" }],
  [on("positioning"), { bought: null, sold: null }],
  [on("ledger"), { premium: "held", tilt: null, calls: null, puts: null }],
  [on("flowlab"), { calls: null, puts: null, net: null }],
  [on("ticker"), { "at spot, per 1%": "gex", price: null }],
].map(([q, names]) => Object.freeze([q, Object.freeze(names)])));

const QUALIFIED = /^(.+), [^,]{1,24}$/;
const SPLITS = /,.*\b(?:side|sessions?|days?|hours?|expir\w+|rank\w*)\b/;
export function keyOfLabel(text, at = null) {
  const own = tidy(text), cut = QUALIFIED.exec(own);
  for (const [q, names] of at && own ? LOCAL : []) {
    const k = Object.hasOwn(names, own) ? own : names["*"] ? "*" : null;
    if (k !== null && at(q)) return names[k];
  }
  return BY_NAME.get(own) || (cut && !SPLITS.test(own) && BY_NAME.get(cut[1])) || null;
}
const BY_COLUMN = new Map(Object.entries(DEFS).flatMap(([k, d]) => (d.col && d.h === null ? [[d.col, k]] : [])));
export const keyOf = (id) => (Object.hasOwn(DEFS, id) ? id : BY_COLUMN.get(id) || null);

export function askable(k, t = null) {
  const d = defOf(k);
  if (!d) return null;
  return t && d.ask ? d.ask.replaceAll("{t}", t) : d.all || null;
}

export function placed(k, universe, t = null) {
  const d = defOf(k), col = d && d.col, m = col ? MEASURES[col] : null, unit = universe && universe.units && universe.units[col], cells = universe && universe.cols && universe.cols[col], i = t && universe && Array.isArray(universe.t) ? universe.t.indexOf(t) : -1;
  if (!m || !Array.isArray(unit) || !(unit[1] > 0) || !Array.isArray(cells)) return null;
  const vals = cells.map((v) => (typeof v === "number" && Number.isFinite(v) ? (d.h ? moveOver(v / unit[1], d.h) : v / unit[1]) : null)), v = i < 0 ? null : vals[i], dist = histogram(vals), year = d.year && universe.cols[d.year] && universe.units[d.year] ? universe.cols[d.year][i] : null, shown = (x) => (d.h ? "\u00b1" + pct(x) : said(m.unit, x, m));
  return { said: v === null || v === undefined ? null : shown(v), value: v ?? null, pct: v === null || v === undefined ? null : shareBelow(vals, v), n: vals.filter((x) => x !== null).length, dist, year: i >= 0 && typeof year === "number" ? Math.round(year / universe.units[d.year][1]) : k === "ivp" && v !== null && v !== undefined ? Math.round(v) : null, median: dist ? shown(dist.median) : null };
}
