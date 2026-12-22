export const YEAR = 252;
export const MONTH = 21;

export const SCREEN_GROUPS = Object.freeze([
  ["vol", "Volatility"], ["flow", "Flow"], ["deal", "Dealers"], ["event", "Events"], ["price", "Price"], ["own", "Ownership"], ["trade", "Trading"],
].map(Object.freeze));

export const KINDS = Object.freeze({
  usd: { base: 1, stored: "usd", said: "$" },
  cap: { base: 1, stored: "usd", said: "$" },
  cash: { base: 1, stored: null, said: "$" },
  count: { base: 1, stored: "contracts", said: "contracts" },
  pct: { base: 0.01, stored: "fraction", said: "%" },
  vol: { base: 0.01, stored: "vol", said: "% a year" },
  pts: { base: 0.01, stored: "vol", said: "vol points" },
  tpts: { base: 0.01, stored: "fraction", said: "points" },
  bp: { base: 0.0001, stored: "fraction", said: "bp" },
  adv: { base: 0.01, stored: "fraction", said: "% of daily volume" },
  advx: { base: 1, stored: "fraction", said: "× daily volume" },
  x: { base: 1, stored: "ratio", said: "×" },
  rx: { base: 1, stored: null, said: "×" },
  pctl: { base: 1, stored: "pct100", said: "of 100" },
  idx: { base: 1, stored: "index100", said: "of 100" },
  sess: { base: 1, stored: "sessions", said: "sessions" },
  days: { base: 1, stored: "days per 252", said: "days" },
  tday: { base: 1, stored: null, said: "typical days" },
  uday: { base: 1, stored: "usual days", said: "usual days" },
});

const PER = Object.freeze({ cap: 1 / 1e8, cash: 1 / 1e4, count: 1 / 100 });

const M = (k, g, label, head, kind, dp, shape, def, words, o) => Object.freeze({
  k, g, label, head, kind, dp, shape, def, words: Object.freeze(words),
  per: PER[kind] || 10 ** dp,
  sub: KINDS[kind].said, signed: false, tone: null, from: null, zero: false, dom: null, ticks: null, first: -1, note: null, late: false, ...o,
});

export const MEASURES = Object.freeze([
  M("px", "price", "Price", "Close", "usd", 2, "log", "The close of the nightly session.",
    ["price", "share price", "stock price", "close", "closing price", "last price"]),
  M("chg", "price", "Day change", "Day", "pct", 2, "sym", "The close against the previous close.",
    ["day change", "change", "chg", "daily change", "price change", "change on the day", "day return", "daily return", "return"],
    { signed: true, tone: "ud" }),
  M("zd", "price", "Typical days moved", "Move", "tday", 2, "sym", "The day's move, counted in the name's own typical days.",
    ["typical days moved", "day move", "signed move", "move in typical days"],
    { signed: true, tone: "ud", from: ["chg", "sig"], sub: "signed, up or down" }),
  M("mv", "price", "Move size", "Size", "tday", 2, "lin", "The same move without its sign, up and down alike.",
    ["move size", "size of move", "size of the move", "absolute move", "size of the day's move"],
    { from: ["chg", "sig"], zero: true, sub: "in typical days" }),
  M("own", "price", "Own move", "Own", "uday", 2, "sym", "The day's move less its market and group parts, in its own usual days.",
    ["own move", "own part", "own part of the move", "move on its own"],
    { signed: true, tone: "ud", sub: "usual days, signed", note: "No value where too few of the group had a price.", late: true }),
  M("mcap", "price", "Market cap", "Cap", "cap", 0, "log", "The market value of the company's shares.",
    ["market cap", "cap", "market value", "market capitalisation", "mcap", "company size"]),
  M("rvol", "price", "Relative volume", "Rel vol", "x", 1, "lin", "Shares traded against their own 30-day average.",
    ["relative volume", "rvol", "rel vol", "relative vol", "volume vs average", "volume against average", "share volume vs average"],
    { zero: true, sub: "× 30-day average" }),
  M("rsi", "price", "RSI", "RSI", "idx", 0, "lin", "Relative strength index over 14 sessions.",
    ["rsi", "rsi 14", "relative strength index", "relative strength"], { ticks: [30, 50, 70], sub: "14 sessions, of 100" }),
  M("bb", "price", "Band position", "Band", "pct", 0, "lin", "Where the close sits in its 20-day Bollinger band: 0 low, 100 high.",
    ["band position", "bollinger", "bollinger band", "bollinger position", "bollinger band position", "position in the band"],
    { ticks: [0, 50, 100], sub: "% of the 20-day band" }),
  M("atr", "price", "True range", "Range", "pct", 1, "lin", "Average true range over 14 sessions, as a share of price.",
    ["true range", "average true range", "atr", "atr 14", "daily range"], { zero: true, sub: "% of price, 14 sessions" }),
  M("sig", "price", "Typical day", "Typical", "pct", 2, "log", "The size of an ordinary daily move over the past year.",
    ["typical day", "typical move", "typical daily move", "ordinary day", "daily sigma"], { sub: "% move" }),
  M("f2", "price", "Days beyond 2x", "Past 2x", "days", 0, "lin", "Days in the last 252 that moved more than 2 typical days.",
    ["days beyond 2x", "days past 2x", "days over 2x", "days beyond 2 typical days", "days past 2 typical days", "big days"],
    { zero: true, sub: "2 typical days, of 252" }),
  M("f3", "price", "Days beyond 3x", "Past 3x", "days", 0, "lin", "Days in the last 252 that moved more than 3 typical days.",
    ["days beyond 3x", "days past 3x", "days over 3x", "days beyond 3 typical days", "days past 3 typical days", "very big days"],
    { zero: true, sub: "3 typical days, of 252" }),
  M("adx", "price", "ADX", "ADX", "idx", 0, "lin", "Trend strength over 14 sessions, without a direction.",
    ["adx", "adx 14", "trend strength"], { sub: "14 sessions, of 100" }),
  M("sma50", "price", "Vs 50-day mean", "50-day", "pct", 1, "sym", "The close against its 50-session average.",
    ["vs 50-day mean", "50-day average", "50-day mean", "vs 50-day average", "distance from the 50-day average", "sma 50"],
    { signed: true, tone: "ud" }),

  M("iv30", "vol", "30-day IV", "30d IV", "vol", 1, "log", "Implied volatility 30 days out, annualised.",
    ["30-day iv", "iv", "iv 30", "30d iv", "implied volatility", "implied vol", "30-day implied volatility", "30-day implied vol", "implied"]),
  M("ivp", "vol", "IV percentile", "IV pctl", "pctl", 0, "lin", "Share of the past year with a lower implied volatility, from the feed.",
    ["iv percentile", "ivp", "iv pct", "implied volatility percentile", "implied vol percentile", "volatility percentile", "vol percentile"],
    { dom: [0, 100], ticks: [0, 25, 50, 75], sub: "of its own past year" }),
  M("vrp", "vol", "IV less realised", "IV − RV", "pts", 1, "sym", "30-day implied volatility less a month's realised volatility.",
    ["iv less realised", "vrp", "premium vs realised", "premium over realised", "premium to realised", "premium against realised", "implied vs realised", "implied less realised", "implied over realised", "implied minus realised", "iv vs realised", "iv over realised", "iv minus realised", "iv vs rv", "iv less rv", "iv minus rv", "iv over rv", "volatility premium", "vol premium", "volatility risk premium", "vol risk premium", "variance risk premium", "variance premium"],
    { signed: true }),
  M("rv20", "vol", "Realised volatility", "RV", "vol", 1, "log", "Volatility of the last 21 daily moves, annualised.",
    ["realised volatility", "realised vol", "realised", "rv", "historical volatility", "historical vol", "hv"], { sub: "% a year, one month" }),
  M("rvr", "vol", "Realised vs typical", "RV ratio", "rx", 2, "log", "A month's realised volatility over that of the name's typical day.",
    ["realised vs typical", "realised to typical", "realised against typical", "realised volatility vs typical", "realised vol vs typical", "realised ratio", "rv vs typical"],
    { from: ["rv20", "sig"], sub: "× typical-day volatility", note: "The middle name is near 1.2×." }),
  M("dIv1d", "vol", "1-day IV change", "IV 1d", "pts", 1, "sym", "30-day implied volatility against the previous session.",
    ["1-day iv change", "iv change 1 day", "iv change on the day", "iv change in a day", "daily iv change", "day iv change", "one-day iv change"],
    { signed: true }),
  M("dIv1w", "vol", "1-week IV change", "IV 1w", "pts", 1, "sym", "30-day implied volatility against one week before.",
    ["1-week iv change", "iv change 1 week", "iv change on the week", "iv change over the week", "iv change in a week", "weekly iv change", "week iv change", "one-week iv change"],
    { signed: true }),
  M("dIv1m", "vol", "1-month IV change", "IV 1m", "pts", 1, "sym", "30-day implied volatility against one month before.",
    ["1-month iv change", "iv change 1 month", "iv change on the month", "iv change over the month", "iv change in a month", "monthly iv change", "month iv change", "one-month iv change"],
    { signed: true }),
  M("ts", "vol", "Term slope", "30/90", "pct", 1, "sym", "30-day over 90-day implied volatility, less one.",
    ["term slope", "term structure", "term structure slope", "iv term slope", "30 over 90", "30/90", "30/90 slope"],
    { signed: true, sub: "%, 30 over 90 days", note: "Above zero, the near end stands over the far end." }),
  M("fs", "vol", "Front slope", "7/30", "pct", 1, "sym", "7-day over 30-day implied volatility, less one.",
    ["front slope", "front stress", "front end slope", "7 over 30", "7/30", "7/30 slope"],
    { signed: true, sub: "%, 7 over 30 days", note: "Above zero, the first week stands over the month." }),
  M("im5", "vol", "5-day priced move", "5d move", "pct", 1, "lin", "The range options price to hold about half the time, 5 days out.",
    ["5-day priced move", "5-day implied move", "5-day expected move", "implied move 5 days", "priced move 5 days", "weekly implied move"],
    { zero: true, sub: "± % of price, half the time" }),
  M("im30", "vol", "30-day priced move", "30d move", "pct", 1, "lin", "The range options price to hold about half the time, 30 days out.",
    ["30-day priced move", "30-day implied move", "30-day expected move", "implied move 30 days", "priced move 30 days", "monthly implied move"],
    { zero: true, sub: "± % of price, half the time" }),

  M("tilt", "flow", "Net premium tilt", "Tilt", "pct", 0, "lin", "Calls bought and puts sold, less the reverse, over all premium.",
    ["net premium tilt", "premium tilt", "tilt", "flow tilt", "net tilt", "net flow tilt", "option flow tilt", "options flow tilt"],
    { signed: true, tone: "ud", sub: "% of premium, bullish up" }),
  M("secDiv", "flow", "Tilt vs sector", "Vs sector", "tpts", 0, "lin", "The name's net premium tilt less that of its sector.",
    ["tilt vs sector", "tilt vs its sector", "tilt against sector", "tilt against its sector", "tilt over its sector", "flow tilt vs sector", "flow tilt vs its sector", "sector divergence"],
    { signed: true, tone: "ud" }),
  M("dDelta", "flow", "Flow delta", "Flow Δ", "adv", 2, "sym", "Directional delta of the day's option flow, over average daily share volume.",
    ["flow delta", "directional delta", "delta flow", "directional delta flow"], { signed: true, tone: "ud" }),
  M("dGamma", "flow", "Flow gamma", "Flow Γ", "bp", 2, "sym", "Directional gamma of the day's option flow, over average daily dollar volume.",
    ["flow gamma", "directional gamma", "gamma flow"], { signed: true, sub: "bp of daily volume" }),
  M("dVega", "flow", "Flow vega", "Flow V", "bp", 2, "sym", "Directional vega of the day's option flow, over average daily dollar volume.",
    ["flow vega", "directional vega", "vega flow"], { signed: true, sub: "bp of daily volume" }),

  M("gexAdv", "deal", "Dealer gamma", "Gamma", "adv", 2, "sym", "Hedging a 1% move asks of dealers, over average daily dollar volume.",
    ["dealer gamma", "gamma", "gex", "gamma exposure", "dealers gamma", "dealers' gamma", "net gamma"],
    { signed: true, tone: "ls", note: "By the feed's convention: dealers long calls, short puts." }),
  M("dex", "deal", "Dealer delta", "Delta", "advx", 2, "sym", "Dealer delta per 1% move over average daily dollar volume.",
    ["dealer delta", "delta exposure", "dealers delta", "dealers' delta"], { signed: true, note: "The feed states no convention for its sign." }),
  M("vanna", "deal", "Dealer vanna", "Vanna", "adv", 2, "lin", "Dealer vanna per 1% move over average daily dollar volume.",
    ["dealer vanna", "vanna", "vanna exposure"], { signed: true, note: "The feed states no convention for its sign." }),

  M("ed", "event", "Next report", "Report", "sess", 0, "lin", "Sessions to the next earnings report, from the nightly session.",
    ["next report", "next earnings", "sessions to report", "sessions to earnings", "sessions to the next report", "next earnings report"],
    { zero: true, first: 1, sub: "sessions away", note: "Counted to the nearer session when the report's hour is not stated." }),
  M("rd", "event", "Last report", "Reported", "sess", 0, "lin", "Sessions since the last earnings report.",
    ["last report", "last earnings", "sessions since report", "sessions since earnings", "sessions since the last report", "last earnings report"],
    { zero: true, first: 1, sub: "sessions ago" }),
  M("erq", "event", "Past report moves", "Vs priced", "x", 2, "lin", "Moves on past reports over the moves options had priced.",
    ["past report moves", "past moves vs priced", "report moves vs priced", "earnings moves vs priced", "past moves against priced", "past report moves vs priced", "report moves vs implied", "earnings moves vs implied"],
    { zero: true, sub: "× priced, 12 quarters" }),

  M("si", "own", "Short interest", "Short int", "pct", 2, "log", "Shares sold short, as a share of the float.",
    ["short interest", "si", "short float", "shares short", "short percent of float", "shares sold short"], { sub: "% of the float" }),
  M("insd", "own", "Insider net dollars", "Insiders $", "cash", 0, "sym", "Insider buys less sells over three months, at tonight's market value.",
    ["insider net dollars", "insider dollars", "net insider dollars", "insider net buying in dollars"],
    { signed: true, tone: "ud", from: ["ins3m", "mcap"], sub: "$, 3 months" }),
  M("ins3m", "own", "Insider net buying", "Insiders", "bp", 2, "sym", "Insider buys less sells over three months, against shares outstanding.",
    ["insider net buying", "net insider buying", "insider net", "insider buys less sells"],
    { signed: true, tone: "ud", sub: "bp of shares, 3 months" }),

  M("ivr", "vol", "IV rank", "IV rank", "idx", 0, "lin", "Where 30-day IV sits between its lowest and highest of the past year.",
    ["iv rank", "ivr", "implied volatility rank", "implied vol rank", "volatility rank", "vol rank"],
    { dom: [0, 100], ticks: [0, 25, 50, 75], sub: "0 its low, 100 its high", late: true }),
  M("skew", "vol", "25-delta skew", "Skew", "pts", 1, "sym", "Implied volatility of the 25-delta put less the call, near 30 days.",
    ["25-delta skew", "skew", "put skew", "25 delta skew", "risk reversal", "volatility skew", "vol skew"],
    { signed: true, sub: "vol points, puts over calls", late: true }),
  M("vov", "vol", "Volatility of IV", "Vol of vol", "vol", 0, "log", "How much 30-day IV itself moves from day to day, annualised.",
    ["volatility of iv", "volatility of volatility", "vol of vol", "vov", "vol of iv"], { sub: "% a year, last 60 days", late: true }),

  M("spr", "trade", "Option spread", "Spread", "pct", 1, "log", "Median quoted spread of the name's options, over their mid price.",
    ["option spread", "spread", "options spread", "median spread", "median option spread", "quoted spread", "option spreads"], { first: 1, sub: "% of the option's mid", note: "Quotes are read after the close, when spreads are wider.", late: true }),
  M("ovr", "trade", "Option volume", "Opt vol", "x", 2, "log", "Contracts traded against the name's own 20-day average.",
    ["option volume", "options volume", "relative option volume", "option volume vs average", "options volume vs average"], { sub: "× its 20-day average", late: true }),
  M("oi", "trade", "Open interest", "OI", "count", 0, "log", "Option contracts open across every strike and expiry.",
    ["open interest", "oi", "option open interest", "contracts open"], { sub: "contracts", late: true }),
]);

export const MEASURE_AT = Object.freeze(Object.fromEntries(MEASURES.map((m, i) => [m.k, i])));

export const measureOf = (k) => (typeof k === "string" && Object.hasOwn(MEASURE_AT, k) ? MEASURES[MEASURE_AT[k]] : null);

const KINSHIP = [
  ["chg", "zd", "mv", "own"], ["zd", "mv", "own"], ["mv", "own"], ["mcap", "px"], ["rsi", "bb", "sma50"], ["bb", "sma50"], ["f2", "f3"],
  ["iv30", "sig", "atr", "rv20", "im5", "im30"], ["sig", "atr", "rv20", "im5", "im30"], ["atr", "rv20", "im5", "im30"], ["rv20", "im5", "im30"], ["im5", "im30"],
  ["vrp", "rvr", "rv20"], ["rvr", "rv20"], ["ivp", "ivr", "dIv1d", "dIv1w", "dIv1m"], ["ivr", "dIv1d", "dIv1w", "dIv1m"], ["dIv1d", "dIv1w", "dIv1m"], ["dIv1w", "dIv1m"], ["ts", "fs"],
  ["tilt", "secDiv", "dDelta"], ["secDiv", "dDelta"], ["dGamma", "dVega"], ["gexAdv", "dex", "vanna"], ["dex", "vanna"], ["ed", "rd"], ["insd", "ins3m"],
];

export const KIN = Object.freeze(Object.fromEntries(MEASURES.map((m) => [m.k, Object.freeze(MEASURES.map((x) => x.k)
  .filter((k) => k !== m.k && KINSHIP.some(([a, ...rest]) => (a === m.k && rest.includes(k)) || (a === k && rest.includes(m.k)))))])));

export const NOT_OFFERED = Object.freeze([
  ["Dealer charm", "the feed states no unit"],
  ["The feed's variance premium", "the feed states no definition"],
  ["The feed's gamma ratio", "the feed states no definition"],
].map(Object.freeze));

export const SECTORS = Object.freeze([
  ["Technology", "Tech", ["technology", "tech", "information technology"]],
  ["Communication Services", "Comms", ["communication services", "communications", "communication", "comms", "telecom"]],
  ["Consumer Cyclical", "Cyclical", ["consumer cyclical", "consumer cyclicals", "cyclical", "cyclicals", "consumer discretionary", "discretionary"]],
  ["Consumer Defensive", "Defensive", ["consumer defensive", "consumer defensives", "consumer staples", "staples", "defensive", "defensives"]],
  ["Healthcare", "Health", ["healthcare", "health care", "health"]],
  ["Financial Services", "Financials", ["financial services", "financials", "financial", "finance"]],
  ["Industrials", "Industrials", ["industrials", "industrial"]],
  ["Energy", "Energy", ["energy"]],
  ["Basic Materials", "Materials", ["basic materials", "materials"]],
  ["Utilities", "Utilities", ["utilities", "utility"]],
  ["Real Estate", "Real estate", ["real estate", "reits", "reit"]],
].map(Object.freeze));

export const sectorShort = (name) => { const s = SECTORS.find((x) => x[0] === name); return s ? s[1] : name || ""; };
