import { MEASURES, histogram, said, shareBelow } from "./flows-ask-kit.js";

const def = (title, what, how, names = [], o = {}) => Object.freeze({ title, what, how, names: Object.freeze(names), col: null, year: null, ask: null, all: null, ...o });

const DOING = "How is {t} doing?", RICH = "Is {t} vol rich?", GAMMA = "Where is dealer gamma for {t}?", SMILE = "What does the {t} smile look like?", FLOW = "What is unusual in {t}?", TODAY = "What is unusual today?", TAKERS = "Are takers buying or selling today?", TIDE = "How is the tide today?", LEAD = "Which sectors lead today?";

export const DEFS = Object.freeze({
  px: def("Price", "The name's last price on the feed.", "Live in the regular session, the official close outside it.", ["price", "last", "last print", "close", "session close", "spot"], { ask: DOING }),
  chg: def("Day change", "The last price against the previous session's close.", "A simple percentage, before any dividend.", ["day", "day change", "change on the day", "today"], { col: "chg", ask: DOING, all: "What moved beyond its typical day?" }),
  sig: def("Typical day", "The size of an ordinary daily move for this name.", "The median absolute log return of 252 sessions, scaled to a deviation.", ["typical day", "typical daily move"], { col: "sig", ask: DOING, all: "Which names have the largest typical day?" }),
  days: def("Move in typical days", "The day's move counted in the name's own typical days.", "The log return divided by the size of its typical day.", ["move, in typical days", "typical days", "move in typical days"], { ask: DOING, all: "What moved beyond its typical day?" }),
  ivdays: def("Move in IV-days", "The day's move counted in the daily moves options had priced.", "Day change over the prior close's 30-day implied volatility for one day.", ["iv-days", "in iv-days", "move, in iv-days"], { ask: RICH, all: "What moved beyond its typical day?" }),
  rare: def("How often", "How often this name moved at least as far in the past year.", "Counted on its own daily closes, never taken from a model.", ["how often", "this name's last year", "rarity"], { ask: DOING, all: "What moved beyond its typical day?" }),
  range52: def("Place in the 52-week range", "How far the price sits from the year's low towards its high.", "0% is the year's low and 100% its high.", ["52-week range", "52w", "52 weeks", "of the way to the high", "position in the 52-week range"], { ask: DOING }),
  mcap: def("Market value", "What all the company's shares are worth together.", "Shares outstanding times the price, as the feed reports it.", ["market value", "market cap", "mkt cap"], { col: "mcap", ask: DOING, all: "Which names have the largest market value?" }),
  rvol: def("Relative volume", "Shares traded against the name's own ordinary day.", "The session's volume over its 30-day average; 1 is ordinary.", ["relative volume", "rel vol", "rvol"], { col: "rvol", ask: DOING, all: "Which names have the highest relative volume?" }),
  rsi: def("RSI", "How one-sided the last 14 sessions were, from 0 to 100.", "Average gain over average gain plus average loss.", ["rsi", "rsi 14"], { col: "rsi", ask: DOING, all: "Which names have the highest RSI?" }),

  iv30: def("30-day implied volatility", "The yearly volatility options price for the next 30 days.", "The feed interpolates it across expiries to a fixed 30 days.", ["30-day implied", "iv 30d", "iv, 30 days", "30-day iv", "iv30", "30-day implied volatility", "implied volatility"], { col: "iv30", year: "ivp", ask: RICH, all: "Which names have the highest implied volatility?" }),
  ivp: def("IV percentile", "The share of the past year's days with a lower implied volatility.", "Today's 30-day reading ranked against its own daily history.", ["iv percentile", "iv pct", "percentile of its year"], { col: "ivp", ask: RICH, all: "Which names have the highest IV percentile?" }),
  ivrank: def("IV rank", "Where implied volatility sits between its one-year low and high.", "0 is the low and 100 the high; one old spike holds it down.", ["iv rank", "1y iv rank", "ivr", "iv rank median"], { ask: RICH, all: "Which names have the highest IV percentile?" }),
  ivmed: def("Median implied volatility", "The middle 30-day implied volatility of the screened names.", "Half of the names sit above it and half below.", ["iv 30d median", "median iv"], { all: "Which names have the highest implied volatility?" }),
  rv: def("Realised volatility", "How much the price has moved over the past month, as a yearly rate.", "The deviation of daily log returns, times the root of 252.", ["realised, 21 sessions", "realised volatility", "realized volatility", "realised", "rv", "rv 21d", "rv 20d", "rv 30d"], { col: "rv20", ask: RICH, all: "Which names have the highest realised volatility?" }),
  vrp: def("Implied less realised", "What options price less what the stock has delivered.", "30-day implied volatility less a month's realised, in volatility points.", ["implied less realised", "vrp", "iv - rv", "over realised"], { col: "vrp", ask: RICH, all: "Which names have the richest volatility?" }),
  model: def("The site's model volatility", "The site's own estimate of volatility over the next 30 days.", "Fitted each night to the name's own daily returns.", ["site's model, 30 days", "site's model", "real world"], { ask: RICH }),
  term: def("Term slope", "Whether near options cost more volatility than later ones.", "30-day over 90-day implied volatility, less one; above zero is inverted.", ["term", "term slope", "30/90"], { col: "ts", ask: RICH, all: "Which names have an inverted term structure?" }),
  skew: def("25-delta skew", "How much dearer downside options are than upside options.", "25-delta put volatility less 25-delta call volatility, in points.", ["skew", "25\u0394 put less call", "25-delta skew"], { ask: SMILE }),
  fly: def("25-delta wings", "How much dearer the two wings are than the middle.", "The average of the 25-delta volatilities less the one at the money.", ["25\u0394 wings less middle", "wings", "butterfly"], { ask: SMILE }),
  atm: def("At-the-money volatility", "Implied volatility at a strike level with the forward price.", "Read from the curve fitted to that expiry's quotes.", ["at the money", "atm", "atm iv"], { ask: SMILE }),
  dIv1d: def("One-day IV change", "How far 30-day implied volatility moved in a day.", "Close to close, in volatility points.", ["one-day iv change", "iv change", "iv 1d"], { col: "dIv1d", ask: RICH, all: "Which names had the largest implied volatility change?" }),
  dIv1w: def("One-week IV change", "How far 30-day implied volatility moved in a week.", "Close to close, in volatility points.", ["one-week iv change", "iv 1w"], { col: "dIv1w", ask: RICH, all: "Which names had the largest implied volatility change this week?" }),
  move: def("Implied move", "The move options price over the stated horizon, either way.", "One standard deviation of implied volatility over that time.", ["10d move", "move", "implied move", "implied, 10 sessions", "implied, 5 sessions", "implied"], { col: "im5", ask: "Chance {t} finishes higher?", all: "Which names have the largest implied move?" }),
  corr: def("Implied correlation", "How closely options price the index's members to move together.", "Backed out of the index's volatility and its members' volatilities.", ["correlation", "implied correlation"], {}),
  disp: def("Dispersion", "How much more volatility members carry than their index.", "The members' weighted implied volatility less the index's, in points.", ["dispersion"], {}),

  tide: def("Market tide", "Net call premium less net put premium, across listed options.", "Ask-side premium adds and bid-side premium subtracts, through the session.", ["net tide", "market tide", "net", "tide"], { all: TIDE }),
  capTide: def("Cap-weighted tide", "Each name's premium tilt, averaged by market value.", "A name's tilt is its net premium over all its premium.", ["cap-weighted tide", "cap-weighted"], { all: TIDE }),
  netCalls: def("Net call premium", "Call premium on the ask side less call premium on the bid side.", "Summed by the feed over the session's trades.", ["net calls", "calls"], { all: TIDE }),
  netPuts: def("Net put premium", "Put premium on the ask side less put premium on the bid side.", "Summed by the feed over the session's trades.", ["net puts", "puts"], { all: TIDE }),
  odte: def("0DTE net premium", "The part of the tide in options that expire today.", "Net calls less net puts, for that expiry alone.", ["0dte", "0dte net"], { all: TODAY }),
  odteShare: def("0DTE share", "How much of the session's premium sits in options expiring today.", "Their premium over the premium of every expiry.", ["0dte share"], { all: TODAY }),
  bias: def("Flow bias", "How one-sided the market's net premium is, by dollars.", "Net premium over the sum of each name's absolute net premium.", ["flow bias", "by dollars"], { all: TIDE }),
  breadth: def("Breadth", "How many screened names were net bought against net sold.", "Each name counts once, whatever its size.", ["breadth", "bought", "sold", "level"], { all: "What moved beyond its typical day?" }),
  tiltAll: def("Breadth tilt", "Names net bought less names net sold, over names measured.", "Plus 1 is every name bought and minus 1 every name sold.", ["by names"], { all: TIDE }),
  topFive: def("Top five share", "How much of the net premium the five largest names hold.", "Measured on absolute net premium.", ["top five"], { all: TODAY }),
  pc: def("Put to call volume", "Put contracts traded for each call contract.", "From the feed's daily totals; 1 is level.", ["put/call", "p/c", "p/c contracts", "put to call", "put to call volume"], { all: TODAY }),
  pcPrem: def("Put to call premium", "Put premium traded for each dollar of call premium.", "Over the session's trades; 1 is level.", ["p/c premium", "put to call premium"], { all: TODAY }),
  offer: def("Offer share", "How much of the sided volume traded on the ask side.", "Volume between the quotes has no side and is left out.", ["call offer share", "put offer share"], { all: TAKERS }),
  prem: def("Net premium", "The name's net call premium less its net put premium.", "Ask-side premium adds and bid-side premium subtracts.", ["net premium", "premium", "net prem", "net prem.", "own net", "net by name"], { ask: FLOW, all: TODAY }),
  tilt: def("Flow tilt", "How one-sided the name's option premium was.", "Net call less net put premium, over all its premium.", ["flow tilt", "tilt"], { col: "tilt", ask: FLOW, all: "Which names have the most bullish flow?" }),
  delta: def("Net delta", "The shares of stock the day's option flow stands for.", "Each trade's delta, signed by the side that crossed the spread.", ["net delta"], { ask: FLOW, all: TODAY }),
  dDelta: def("Flow delta", "The stock the day's option flow stands for, against volume.", "Its net delta over the day's share volume.", ["flow delta"], { col: "dDelta", ask: FLOW, all: "Which names have the largest flow delta?" }),
  nope: def("NOPE", "Net option delta against the stock's own volume.", "Call delta less put delta traded, over shares traded.", ["nope"], { ask: FLOW }),
  agg: def("Aggressor", "Contracts traded on the ask side less those on the bid side.", "Calls less puts, over the strikes of the chain.", ["aggressor"], { ask: FLOW }),
  askShare: def("Ask side", "How much of the sided premium traded on the ask side.", "Premium between the quotes has no side and is left out.", ["ask side", "ask share", "bought, ask side", "ask-side share"], { ask: FLOW, all: TAKERS }),
  bidSide: def("Bid side", "Premium of the trades on the bid side.", "A seller crossed the spread to trade them.", ["bid side", "sold, bid side"], { all: TAKERS }),
  noSide: def("Side unknown", "Premium the feed could not place on either side.", "Trades between the quotes, spreads and crosses.", ["side unknown", "with no side"], { all: TAKERS }),
  bull: def("Bullish less bearish", "Premium leaning up less premium leaning down.", "Calls bought and puts sold count as bullish, by convention.", ["bullish less bearish"], { ask: FLOW, all: TODAY }),
  flagged: def("Flagged windows", "Bursts of trading in one contract that the feed picked out.", "A window's premium is the sum over its trades.", ["flagged windows", "alerts", "windows"], { ask: FLOW, all: TODAY }),
  sector: def("Sector lean", "How one-sided the options on the sector's fund were.", "The fund's net premium over all of its premium.", ["sector lean", "lean", "sector tides"], { all: LEAD }),
  fundTide: def("Fund tide", "Net option premium in this fund over the session.", "Net call premium less net put premium.", ["spy", "qqq", "iwm", "dia"], { ask: FLOW }),

  gex: def("Dealer gamma", "The stock dealers trade to stay hedged after a 1% move.", "On the feed's convention: dealers hold long calls and short puts.", ["dealer \u03b3", "dealer gamma", "dealer gamma per 1%", "at the price, per 1%", "\u03b3", "short \u03b3"], { ask: GAMMA, all: "Which names have the most dealer gamma?" }),
  gexAdv: def("Dealer gamma, relative", "Dealer gamma per 1% move, against the stock's own trading.", "Its dollars over average daily dollar volume, on the feed's convention.", ["dealer gamma over volume"], { col: "gexAdv", ask: GAMMA, all: "Which names have the most dealer gamma?" }),
  flip: def("Gamma flip", "The price at which dealer gamma changes sign.", "Above it hedging leans against moves; below it hedging follows them.", ["flip", "gamma flip"], { ask: GAMMA }),
  callWall: def("Call wall", "The strike that holds the most call gamma.", "Read from open interest across the listed expiries.", ["call wall"], { ask: GAMMA }),
  putWall: def("Put wall", "The strike that holds the most put gamma.", "Read from open interest across the listed expiries.", ["put wall"], { ask: GAMMA }),
  pain: def("Max pain", "The price at which expiring options pay their holders least.", "Summed over the open interest of the near expiry.", ["max pain"], { ask: GAMMA }),
  charm: def("Overnight hedge", "Stock dealers trade by tomorrow if nothing else changes.", "Options lose delta as time passes; this is that change in dollars.", ["overnight"], { ask: GAMMA }),
  vanna: def("Hedge after a volatility move", "Stock dealers trade if volatility rises by one deviation.", "The book's vanna times an ordinary change in volatility.", ["vol +1 sd"], { ask: GAMMA }),
  gammaSd: def("Hedge after a price move", "Stock dealers trade if the price rises by one deviation.", "The book's gamma times an ordinary daily move.", ["spot +1 sd"], { ask: GAMMA }),

  si: def("Short interest", "Shares sold short as a share of the float.", "Settled twice a month, so it can be two weeks old.", ["short interest", "short float", "si"], { col: "si", ask: "What is {t}'s short interest?", all: "Which names have the highest short interest?" }),
  svol: def("Short volume share", "How much of the last five sessions' volume was sold short.", "Its z compares that share with the sixty sessions before.", ["short vol", "short volume", "short volume share"], { ask: "What is {t}'s short interest?", all: "Which names have the highest short interest?" }),
  borrow: def("Borrow fee", "The yearly cost of borrowing the stock to sell it short.", "The feed's latest quoted fee.", ["borrow", "borrow fee"], { ask: "What is {t}'s short interest?" }),
  ins3m: def("Insider net buying", "Insiders' open-market buys less their sells.", "Over three months, against shares outstanding.", ["insider net buying", "insiders 90d", "insiders"], { col: "ins3m", ask: DOING, all: "Where are insiders buying?" }),
  rating: def("Analyst ratings", "How the firms that cover the name rate it now.", "Each firm's latest rating inside 90 days counts once.", [], { ask: DOING }),
  report: def("Next report", "The next date the company is due to report.", "The calendar's date, estimated until the company confirms it.", ["next report", "in sessions"], { ask: DOING, all: "Who reports this week?" }),
  erImplied: def("Implied report move", "The move options price for the report alone.", "The extra variance of the expiry that spans it.", ["implied report move"], { ask: RICH, all: "Who reports this week?" }),
  erq: def("Report moves over implied", "How past report moves compare with what options had priced.", "The median ratio; above 1, the stock moved more than priced.", ["report moves over implied", "beat"], { col: "erq", ask: DOING, all: "Who reports this week?" }),

  score: def("Score", "How strongly the options inputs lean, from \u2212100 to +100.", "Ranked against every scored name, with sector and size taken out.", ["score", "options score", "median", "change"], { ask: DOING, all: TODAY }),
  family: def("Input group", "One group of the inputs behind the score, on its own.", "Flow, positioning and path are signed; volatility and quality are not.", [], { ask: DOING }),
  agr: def("Agreement", "How far the inputs behind a score point the same way.", "It also counts how much was measured and how long flow persisted.", ["conviction", "conv", "cnv", "agreement", "agr"], { ask: DOING }),
  cleared: def("Cleared", "Names whose score is past the dead band on this side.", "Names inside the band reach neither board.", ["cleared", "bullish", "bearish", "scored"], { all: TODAY }),
  fresh: def("New to this side", "Names on this board that were not on the last one.", "Compared with the previous session's board.", ["new"], { all: TODAY }),
  band: def("Distance to the band", "How far the score sits from joining a board.", "In score points, from the nearer edge of the dead band.", ["to band"], { ask: DOING }),

  odds: def("Market-implied chance", "The chance options price for finishing past a price.", "Read from the slope of the expiry's fitted curve, not a forecast.", ["market-implied", "implied chance"], { ask: "Chance {t} finishes higher?" }),
  oddsModel: def("The site's model chance", "The chance the site's own model gives the same finish.", "Its paths follow the name's own returns, not option prices.", ["model-implied"], { ask: "Chance {t} finishes higher?" }),
  half: def("Half fall inside", "The middle half of the prices options point to at expiry.", "A quarter sits below it and a quarter above.", ["half fall inside"], { ask: "Chance {t} finishes higher?" }),
  rho: def("Rank correlation", "How closely two names move together beyond the market.", "Spearman's correlation of daily moves, the market's part removed.", ["rank correlation", "mean correlation", "correlation beyond the market"], { ask: "What moves with {t}?" }),
  beta2: def("Moves the market explains", "How much of the name's daily moves the market accounts for.", "The R squared of its returns on the market fund's.", ["moves the market explains"], { ask: "What moves with {t}?" }),
  gap: def("Gap from its norm", "How far a fund stands from its usual place against the others.", "Its relative log price less its own slow average.", ["gap from its own norm", "gap"], { ask: DOING }),
  ratio: def("Premium \u00f7 collateral", "What the sale pays for each dollar of collateral.", "The bid of one contract over the cash or stock it ties up.", ["premium \u00f7 collateral", "ratio"], { ask: RICH }),
  win: def("Win % (implied)", "The chance options price for the sale to end in profit.", "Read from the expiry's fitted curve, not a forecast.", ["win % (implied)", "win %", "win"], { ask: "Chance {t} finishes higher?" }),
});

const tidy = (s) => String(s || "").toLowerCase().replace(/[\u2212\u2013\u2014]/g, "-").replace(/\u2019/g, "'").replace(/\s+/g, " ").replace(/[\s:\u00b7.]+$/g, "").trim();
const BY_NAME = new Map(Object.entries(DEFS).flatMap(([k, d]) => d.names.map((n) => [tidy(n), k])));

export const COLUMN_KEYS = Object.freeze({ s: "score", cnv: "agr", px: "px", netPrem: "prem", hm: "move", g: "gex", ivr: "ivrank", vrpP: "vrp", siP: "si", band: "band", rvol: "rvol", pcr: "pc", w52: "range52", strip: "score" });

export const PLACES = Object.freeze([
  ["#hmTideV", "tide"], ["#hmTideCw", "capTide"], [".hm-prem", "prem"], [".hm-conv", "agr"], [".hm-score", "score"], [".hm-chg", "chg"], [".hm-qpx", "px"], [".hm-mpx-v", "px"], [".hm-qiv", "iv30"], [".hm-qd", "ivdays"], [".hm-cell-v", "sector"], ["#ccBullSub, #ccBearSub", "cleared"],
  ["#ftPxV, #ftLast", "px"], [".ftg-card[data-card=\"signal\"] .ftg-f", "score"], [".ftg-fv", "family"], [".bd-chg", "chg"], [".bd-px", "px"], [".mv-v", "ivdays"], [".mv-chg", "chg"], [".mv-chip2", "rare"], [".fin-recl", "rating"],
].map((x) => Object.freeze(x)));

const QUALIFIED = /^(.+), [^,]{1,24}$/;
export function keyOfLabel(text) {
  const own = tidy(text), cut = QUALIFIED.exec(own);
  return BY_NAME.get(own) || (cut && BY_NAME.get(cut[1])) || null;
}
const BY_COLUMN = new Map(Object.entries(DEFS).flatMap(([k, d]) => (d.col ? [[d.col, k]] : [])));
export const keyOf = (id) => (Object.hasOwn(DEFS, id) ? id : BY_COLUMN.get(id) || null);

export function askable(k, t = null) {
  const d = Object.hasOwn(DEFS, k) ? DEFS[k] : null;
  if (!d) return null;
  return t && d.ask ? d.ask.replaceAll("{t}", t) : d.all || null;
}

export function placed(k, universe, t = null) {
  const d = Object.hasOwn(DEFS, k) ? DEFS[k] : null, col = d && d.col, m = col ? MEASURES[col] : null, unit = universe && universe.units && universe.units[col], cells = universe && universe.cols && universe.cols[col], i = t && universe && Array.isArray(universe.t) ? universe.t.indexOf(t) : -1;
  if (!m || !Array.isArray(unit) || !(unit[1] > 0) || !Array.isArray(cells)) return null;
  const vals = cells.map((v) => (typeof v === "number" && Number.isFinite(v) ? v / unit[1] : null)), v = i < 0 ? null : vals[i], dist = histogram(vals), year = d.year && universe.cols[d.year] && universe.units[d.year] ? universe.cols[d.year][i] : null;
  return { said: v === null || v === undefined ? null : said(m.unit, v, m), value: v ?? null, pct: v === null || v === undefined ? null : shareBelow(vals, v), n: vals.filter((x) => x !== null).length, dist, year: i >= 0 && typeof year === "number" ? Math.round(year / universe.units[d.year][1]) : k === "ivp" && v !== null && v !== undefined ? Math.round(v) : null, median: dist ? said(m.unit, dist.median, m) : null };
}
