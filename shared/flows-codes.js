const TICKER = "/flows/ticker/?t={t}";
const MARKET = "/flows/market/#view=";
const EVENTS = "/flows/events/#view=";
const MACRO = "/flows/macro/#view=";
const MONEY = "/flows/positioning/#view=";
const LAB = "/flows/flowlab/#view=";
const STATUS = "/flows/status/#view=";

const GROUPS = [
  ["name", "One name"],
  ["today", "Today"],
  ["market", "Market"],
  ["find", "Find"],
  ["calendar", "Calendar"],
  ["money", "Money"],
  ["macro", "Macro"],
  ["tools", "Tools"],
  ["lab", "Flow Lab"],
  ["site", "Site"],
];

const row = (group, code, title, words, href, named = null, more = {}) => Object.freeze({
  code, title, words, group, href, named, glyph: more.glyph || "chev", need: more.need || null, needNamed: more.needNamed || null, namedTitle: more.namedTitle || null,
});

const ROWS = [
  row("name", "PRICE", "Price chart", "chart candles indicators levels bars line history close range", null, TICKER, { glyph: "bars" }),
  row("name", "SURF", "Volatility surface", "surface terrain 3d local volatility smile skew term iv", null, TICKER + "&chart=surface", { glyph: "wave" }),
  row("name", "ODDS", "Chance of a price", "odds probability chance finish above below distribution density market implied model worlds touch", null, TICKER + "#worlds", { glyph: "quad" }),
  row("name", "GEX", "Dealer gamma by strike", "gamma gex dealer exposure call wall put wall flip max pain levels", null, TICKER + "#gamma", { glyph: "gamma" }),
  row("name", "FLOW", "Option flow today", "flow premium net aggressor path calls puts bought sold", null, TICKER + "#flow", { glyph: "unusual" }),
  row("name", "FIN", "Financials", "financials revenue sales income profit margin balance sheet cash debt pe ratio multiple valuation overvalued undervalued earnings per share eps growth analyst analysts rating target owns owners holders segments fundamentals", null, TICKER + "#fin", { glyph: "stack", needNamed: "design" }),
  row("name", "MOVE", "How far it moves", "move lab typical day size ladder rare moves with partners correlation", null, TICKER + "#movelab", { glyph: "wave" }),
  row("name", "WHY", "Why it moved", "why moved split market group own part cause", null, TICKER + "#why", { glyph: "boards", needNamed: "design" }),
  row("name", "DAYS", "Days like this", "days like similar sessions analogue what followed after next", null, TICKER + "#days", { glyph: "cal", needNamed: "design" }),
  row("name", "IDEAS", "Priced structures", "ideas structures trades engine spreads candidates", null, TICKER + "#ideas", { glyph: "flask" }),
  row("name", "MAP", "Volatility map", "volatility map cone heat expiry strike", null, TICKER + "#volmap", { glyph: "boards" }),
  row("name", "HEDGE", "Dealer hedging", "hedge hedging vanna charm delta grid", null, TICKER + "#hedge", { glyph: "shield" }),
  row("name", "HMAP", "Dealer hedging map", "hedging map dealer pressure gamma ahead price time expiry must trade", null, TICKER + "#hedgemap", { glyph: "gamma", needNamed: "design" }),
  row("name", "SIGNAL", "The score, explained", "signal score conviction agreement why", null, TICKER + "#signal", { glyph: "live" }),
  row("name", "PRINT", "Contracts, dark pool", "prints dark pool off exchange blocks contracts largest", null, TICKER + "#topContracts", { glyph: "list" }),
  row("name", "PRIV", "Private markets", "private companies investor funding venture", null, TICKER + "#private", { glyph: "globe", needNamed: "macro" }),
  row("name", "RESP", "Price response", "response dealer gamma price recorded research", null, TICKER + "&chart=response", { glyph: "gamma", needNamed: "research" }),
  row("name", "GRID", "All modules, one page", "grid everything modules long page all", null, TICKER + "#ftGrid", { glyph: "boards" }),

  row("today", "HOME", "Home", "home today start summary brief overview", "/flows/", null, { glyph: "home" }),
  row("today", "FALL", "Waterfall of flow", "waterfall fall live unusual flagged alerts sweeps rain sound", "/flows/waterfall/", null, { glyph: "unusual" }),
  row("today", "WATCH", "Watchlist", "watchlist watch my list names saved stars", "/flows/watch/", null, { glyph: "star" }),
  row("today", "BOOK", "Your book", "book positions portfolio profit loss risk held add", "/flows/book/", null, { glyph: "book" }),
  row("today", "FLAG", "Flagged now", "now flagged live window popout", "/flows/now/", null, { glyph: "live" }),

  row("market", "FLOOR", "Flagged premium", "floor flagged premium class index funds sector funds stocks", MARKET + "floor", null, { glyph: "market" }),
  row("market", "TIDE", "Market tide", "tide net premium calls puts daily cap weighted index nasdaq session breadth advancers books fund shares", MARKET + "tide", null, { glyph: "wave" }),
  row("market", "SECT", "Sector tides", "sectors sector map net bought sold index indices spy qqq iwm dia etf funds", MARKET + "sectors", null, { glyph: "boards" }),
  row("market", "NET", "Flow network", "network flow paths sector side name lean flagged windows open interest added", MARKET + "flow", TICKER + "#network", { glyph: "bubble", namedTitle: "Flow network" }),
  row("market", "VOL", "Volatility desk", "vix vol volatility desk iv rank implied realised term regime dispersion pairs", MARKET + "volatility", TICKER + "#vol", { glyph: "wave", namedTitle: "Volatility in depth" }),
  row("market", "LEDG", "Premium ledger", "ledger premium bought sold side unknown sectors balance", "/flows/ledger/", "/flows/ledger/#scope=name%3A{t}", { glyph: "levels", namedTitle: "Premium ledger" }),

  row("find", "SCRN", "Screener", "screener screen filter measures every name rank", "/flows/screen/", null, { glyph: "list" }),
  row("find", "FIELD", "Field of every name", "field map every name light replay relations correlation groups partners cluster together", "/flows/field/", null, { glyph: "bubble" }),
  row("find", "BULL", "Bullish board", "bullish long board calls up score", "/flows/long/", null, { glyph: "long" }),
  row("find", "BEAR", "Bearish board", "bearish short board puts down score", "/flows/short/", null, { glyph: "short" }),
  row("find", "MOVES", "Moves in typical days", "moves typical day large moved unusual size extremes risers fallers gainers losers movers biggest", "/flows/moves/", "/flows/moves/#t={t}", { glyph: "wave", namedTitle: "Its move on the map" }),
  row("find", "ROT", "Rotation", "rotation gold silver copper miners metals funds relative", "/flows/rotation/", null, { glyph: "quad" }),

  row("calendar", "EVTS", "The week ahead", "events week calendar ahead schedule", EVENTS + "ahead", null, { glyph: "cal" }),
  row("calendar", "EARN", "Earnings calendar", "earnings reports reporting results quarter report risk implied move straddle", EVENTS + "reports", TICKER + "#events", { glyph: "cal", namedTitle: "Earnings history" }),
  row("calendar", "ECON", "Economic releases", "economic releases cpi jobs payrolls fomc fed calendar", EVENTS + "macro", null, { glyph: "globe" }),
  row("calendar", "FDA", "FDA dates", "fda drug approval pdufa trial biotech", EVENTS + "fda", null, { glyph: "flask" }),
  row("calendar", "IPO", "New issues", "ipo new issues listing offering", EVENTS + "issues", null, { glyph: "star" }),
  row("calendar", "POLI", "Policy events", "policy tariff president schedule government", EVENTS + "policy", null, { glyph: "hall" }),
  row("calendar", "HALT", "Trading halts", "halts halted paused resume", EVENTS + "halts", null, { glyph: "stop", need: "halts" }),
  row("calendar", "REACT", "Reactions to reports", "reaction reacted after earnings moved", EVENTS + "reaction", null, { glyph: "up" }),

  row("money", "CONG", "Congress trades", "congress political politicians senate house disclosures", "/flows/political/", null, { glyph: "hall" }),
  row("money", "POS", "Holders and insiders", "positioning holders institutions rotation sectors", "/flows/positioning/", TICKER + "#pos", { glyph: "stack", namedTitle: "Shorts and insiders" }),
  row("money", "FUND", "Fund filings", "13f filings funds institutions holdings quarter", MONEY + "books", null, { glyph: "stack" }),
  row("money", "INSD", "Insider trades", "insider insiders buying selling form 4 officers directors", MONEY + "insiders", null, { glyph: "stack" }),
  row("money", "SHRT", "Short side", "short interest borrow fee rate failures deliver squeeze", MONEY + "short", null, { glyph: "short" }),

  row("macro", "MACRO", "Macro overview", "macro overview economy cross asset", "/flows/macro/", null, { glyph: "globe" }),
  row("macro", "RATES", "Rates and the curve", "rates treasury yields curve 2s10s bond bonds", MACRO + "rates", null, { glyph: "globe" }),
  row("macro", "FX", "Currencies", "fx currencies dollar euro yen lira", MACRO + "fx", null, { glyph: "globe" }),
  row("macro", "CMDT", "Commodities", "commodities oil gold copper gas", MACRO + "commod", null, { glyph: "globe" }),
  row("macro", "CRYP", "Crypto", "crypto bitcoin btc ether eth", MACRO + "crypto", null, { glyph: "globe" }),
  row("macro", "FUT", "Futures", "futures contracts front month", MACRO + "futures", null, { glyph: "globe" }),
  row("macro", "PRED", "Prediction markets", "prediction markets polls event contracts odds", MACRO + "odds", null, { glyph: "globe" }),
  row("macro", "SEAS", "Seasonality", "seasonality month history average", MACRO + "season", null, { glyph: "cal" }),

  row("tools", "DRAW", "Draw your view", "draw your view bend shape belief outlook trade fits", "/flows/draw/", "/flows/draw/?t={t}", { glyph: "draw", namedTitle: "Draw your view of it" }),
  row("tools", "WORK", "Workspace", "workspace screen layout panes arrange tile several charts side", "/flows/work/", "/flows/work/#t={t}", { glyph: "work", namedTitle: "Everything on one screen" }),
  row("tools", "VIEW", "Strategy lab", "strategy view payoff structure price legs builder chain", "/flows/strategy/", "/flows/strategy/?t={t}", { glyph: "flask", namedTitle: "Price a structure" }),
  row("tools", "DESK", "Premium desk", "premium desk sell puts covered calls income collateral yield", "/flows/desk/", "/flows/desk/?t={t}", { glyph: "layers", namedTitle: "Premium to sell" }),

  row("lab", "LAB", "Contract screen", "flow lab contract screen presets", LAB + "screen", LAB + "strikes&t={t}", { glyph: "flask", namedTitle: "Flow by strike" }),
  row("lab", "GREEK", "Greek flow", "greek flow delta vega directional", LAB + "greeks", LAB + "greeks&t={t}", { glyph: "vega", namedTitle: "Greek flow" }),
  row("lab", "LADDR", "Price ladders", "ladder price levels volume by price", LAB + "ladders", LAB + "ladders&t={t}", { glyph: "levels", namedTitle: "Price ladder" }),
  row("lab", "ROUTE", "Exchange routing", "routing exchange venue codes", LAB + "routing", LAB + "routing&t={t}", { glyph: "list", namedTitle: "Where it trades" }),
  row("lab", "LIT", "Large lit prints", "lit prints exchange large", LAB + "lit", null, { glyph: "list" }),
  row("lab", "GROUP", "Flow by group", "groups flow group themes", LAB + "groups", null, { glyph: "boards" }),

  row("site", "PAGES", "All pages", "all pages map index sitemap everything", "/flows/atlas/", null, { glyph: "boards" }),
  row("site", "FLOW2", "Flows 2", "flows 2 now panes", "/flows/2/", null, { glyph: "home" }),
  row("site", "ABOUT", "About Flows", "about help keyboard shortcuts what is flows", "/flows/about/", null, { glyph: "info" }),
  row("site", "STAT", "Site status", "status health engines rail nightly", STATUS + "health", null, { glyph: "live" }),
  row("site", "CAP", "Capacity", "capacity budget calls neurons limits", STATUS + "capacity", null, { glyph: "bars" }),
  row("site", "LAT", "Latency", "latency delay seconds behind feed", STATUS + "latency", null, { glyph: "clock" }),
  row("site", "COVER", "Data coverage", "coverage keys nightly data age", STATUS + "coverage", null, { glyph: "shield" }),
];

const SAYS = Object.freeze({
  PRICE: "Candles with indicators, the dealer levels and the strike rail.",
  SURF: "Implied volatility over strike and expiry, as a surface you can turn.",
  ODDS: "What options price for a finish against what its history implies.",
  GEX: "Where dealers hold gamma by strike, with the flip and the walls.",
  FLOW: "The session's premium by minute, and which side it traded on.",
  FIN: "Revenue, margins, cash, segments, estimates and holders.",
  MOVE: "The size of its ordinary day, and how often it moves further.",
  WHY: "The day's move split into the market, its group and its own part.",
  DAYS: "The past sessions most like the last one, and what came next.",
  IDEAS: "Structures the engine priced on this name's own smile.",
  MAP: "Implied volatility for every expiry, from two deviations down to two up.",
  HMAP: "How much dealers must trade as price moves, fifteen sessions ahead.",
  HEDGE: "What dealers trade as time, price and volatility change.",
  SIGNAL: "The inputs behind the score, and where they disagree.",
  PRIV: "Private companies it has backed, and private peers by funding.",
  RESP: "Dealer gamma at each price, beside the last closes.",
  GRID: "Every module of the name's page, one under another.",
  HOME: "The market on one screen: tide, boards, leaders and what changed.",
  FALL: "Flagged windows falling as they arrive, sized by premium.",
  WATCH: "Your names, with what each did since you last looked.",
  BOOK: "Your own positions as one field of profit and loss.",
  FLAG: "The newest flagged windows in a small window of their own.",
  FLOOR: "Flagged premium by class: index funds, sectors and stocks.",
  SESS: "The day by sector and minute, each flagged window a light.",
  TIDE: "Net premium through the session, in dollars and by market value.",
  SECT: "Which sectors were net bought and net sold, by size.",
  INDX: "Options premium in the index funds against their price.",
  NET: "How flagged premium runs from sector to side to name.",
  EXTR: "The largest moves, measured against what options had priced.",
  REL: "Groups of names whose daily moves track each other.",
  PRINT: "The largest off-exchange prints, volumes and insider totals.",
  CONTX: "Advancers, expiries, the volatility radar and industry groups.",
  VOL: "Implied against realised volatility, by name and for the market.",
  LEDG: "Premium bought against premium sold, by sector, to the dollar.",
  SCRN: "Every name and every measure, filtered as you drag.",
  FIELD: "Every name as a light, placed by how names move together.",
  BULL: "Names whose options inputs lean up, ranked by score.",
  BEAR: "Names whose options inputs lean down, ranked by score.",
  MOVES: "Every name's move in its own typical days, on one field.",
  ROT: "Twelve funds placed by strength against their own norm.",
  EVTS: "Reports, releases and drug dates for the next five sessions.",
  EARN: "Who reports when, with the move options price for it.",
  RISK: "The cost of holding each name through its report.",
  ECON: "Economic releases by day, with the previous reading.",
  FDA: "Drug decisions and trial dates, by name.",
  IPO: "Companies about to list, and how recent issues traded.",
  POLI: "Policy dates and speeches on the calendar.",
  HALT: "Names halted today, and when trading resumed.",
  REACT: "How names moved on the session after their report.",
  CONG: "Disclosed trades by stock, with how late each was filed.",
  POS: "Which sectors institutions added to and cut.",
  FUND: "What funds held at the last quarter's filing.",
  INSD: "Insiders' open-market buys and sells, by name.",
  SHRT: "Short interest, borrow cost and failures to deliver.",
  MACRO: "Rates, currencies, commodities and crypto on one screen.",
  RATES: "Treasury yields and the shape of the curve.",
  FX: "The major currencies against the dollar.",
  CMDT: "Oil, gas, metals and crops, with their year.",
  CRYP: "The large coins and their recent move.",
  FUT: "The most active contract of each futures market.",
  PRED: "What prediction markets price for the next releases.",
  SEAS: "How each month has gone, with how sure that is.",
  DRAW: "Bend the market's odds to yours, and see the trade that fits.",
  WORK: "Up to nine linked panes on one screen, from codes or a sentence.",
  VIEW: "Price a structure on the name's own smile, leg by leg.",
  DESK: "What a sale of premium pays for the collateral it ties up.",
  LAB: "Contracts filtered by size, side, expiry and strike.",
  GREEK: "The delta and vega the day's flow stands for, by minute.",
  LADDR: "Where volume traded, by option strike and by stock price.",
  ROUTE: "Which exchanges a name's options trade on.",
  LIT: "Large option prints on the exchanges, newest first.",
  GROUP: "Net premium by theme and industry group.",
  PAGES: "Every page of the site on one map.",
  FLOW2: "Nine panes of the market on one screen.",
  ABOUT: "What Flows does, what it promises and its shortcuts.",
  STAT: "Whether each engine ran, and when.",
  CAP: "What the site has used of each limit today.",
  LAT: "How far each feed stands behind the exchange.",
  COVER: "Every stored key, its age and its size.",
});

export const CODE_GROUPS = Object.freeze(GROUPS.map(([id, title]) => Object.freeze({ id, title })));
export const CODES = Object.freeze(ROWS.map((r) => Object.freeze({ ...r, says: SAYS[r.code] || null })));
export const AWAITING = Object.freeze([]);

const BY_CODE = new Map(CODES.map((c) => [c.code, c]));

export const codeOf = (code) => BY_CODE.get(String(code || "").toUpperCase()) || null;

export const slugOf = (address) => {
  const m = /^\/flows\/(?:([a-z0-9-]+)\/)?(?:[?#]|$)/.exec(String(address || ""));
  return m ? m[1] || "overview" : null;
};

export const viewOf = (address) => {
  const m = /#(?:.*&)?view=([a-z]+)/.exec(String(address || ""));
  return m ? m[1] : null;
};

const words = (open) => (open instanceof Set ? open : new Set(Array.isArray(open) ? open : String(open || "").split(/\s+/).filter(Boolean)));

const passes = (address, need, open) => address !== null && open.has(slugOf(address)) && (need === null || open.has(need));

export function openCodes(open) {
  const set = words(open);
  const out = [];
  for (const c of CODES) {
    const plain = passes(c.href, c.need, set), named = passes(c.named, c.needNamed, set);
    if (!plain && !named) continue;
    out.push(Object.freeze({
      code: c.code, title: c.title, says: c.says, words: c.words, group: c.group, glyph: c.glyph,
      href: plain ? c.href : null, named: named ? c.named : null, namedTitle: c.namedTitle || c.title,
    }));
  }
  return Object.freeze(out);
}

export function addressOf(code, ticker = null) {
  if (!code) return null;
  if (ticker) return code.named === null ? null : code.named.split("{t}").join(encodeURIComponent(ticker));
  return code.href;
}
