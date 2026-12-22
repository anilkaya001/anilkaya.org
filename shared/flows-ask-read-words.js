export const wordSet = (text) => new Set(text.split(/\s+/).filter(Boolean));

export const COMMON = wordSet("beta theta vega a about above abs ace act add after again age ago ahead ai air all almost also am american amp an and angle another ant any anyone app apps are arm around art as ask at atm atr away back bad ball band bank banks be bear bearish beat beats been before being below best bet better beyond big bigger biggest bill bit block blue book both box brown bull bullish but buy buying by cake call calls can cap car care case cash cat cede change cheap check chip chips clear close closed code cost could cut cuts data date day days deal dealer dealers dec deck delta did do doc does down drop dte due each earn early eat economy edge end energy enough etf etfs eu even ever every ex expect expiry eye face fact fall fast fda fed feel few fig find fine first five flat flex flow flows fly fomc for form four free fresh friday from fun fund funds future fx gain gains gamma gap gas gdp get give global go going gold good got grab great group grow had has have he head hear her here high higher him his hit hold home hood hot hour how i if in inch index into iot ipo is it item its iv iv30 jan job jobs june just keep key know land large last late lead leader lean least less let level levels life light like line link list lite live long look love low lower lunar lunch lung mad made main make man many mar march mark market matter may me mean met might mind mod model moment monday money month months moon more most move moved moves much must my name names near need net never new news next night nine no none nor not note now of off office oi oil ok okay old on one only open opinion option options or order other otm our out over own pace pair part past path pattern pay pe peer peers pen people per pick pin place plan play please plug pm point pool poor pop post power ppi pre price prices prime print pull pure put puts question quick quiet race rally range rank rate rates ratio read real reason red rent rest rich right rise risk road rock roll room rose row rsi rule run rv safe sales same saw say says scale sea sec see sell selling sent set seven shake shares she shop short should show side sign silver since six size skew sky slow small smile snap snow so soft some son soon spend spot spread square star start stay step still stock stocks stop strategy strong such sun super swing ta take talk tap target team tech tell ten term test than that the their them then there these they thing things think this three ticker tide tile time times to today too top touch trade trades trading tree trend true trust try turn tuesday two uk under unity until up us usd use used using utc value vega very via view visa vol volume vrp vs wait wall walls want war was watch wave way we week weeks weather well went were wet what when where which while who whose why wide will win wing wise with wolf wood word words work world worth would write x year years yes yet yoga you young your ytd");

export const GLUE = wordSet("getting load pull bring r u ur n than whats wheres whos hows whens a an the of for in on at to from by with into onto about as is are was were be been being am do does did done has have had can could would will shall may might must i me my mine we us our you your it its they them their he she this that these those there here so then just only even really very quite pretty please pls plz show give tell get see look looking find list let lets hey hi hello yo ok okay thanks thank ty want like know think much many some any all each every kind sort type bit lot right now currently rn atm still yet already ever again also too both and or but well actually basically maybe perhaps hmm um uh what whats which who whom whose when where how wanna gonna gotta going go goes one ones thing things me's stuff got need does's current latest recent overall general generally around near doing i'm im i'd id ill whats's");

const phrases = (text) => text.split("|").map((x) => x.trim()).filter(Boolean);
const E = (tag, val, text) => ({ tag, val, list: phrases(text) });

export const LEXICON = Object.freeze([
  E("cond", 1, "if|unless|assuming|provided|suppose|supposing|given that|in case|as long as"),
  E("exc", 1, "except|excluding|excl|without|besides|other than|apart from|aside from|but not|not including|leaving out|ignoring"),
  E("neg", 1, "not|no longer|never|dont|doesnt|didnt|isnt|arent|wasnt|wont|cant|cannot|wouldnt|shouldnt|couldnt|hasnt|havent|aint|fail to|fails to|failing to|unable to"),
  E("cause", 1, "why|how come|reason|reasons|because|cause|causes|caused|causing|whats behind|what is behind|what drove|whats driving|what is driving|what made"),
  E("advice", 1, "should i|should we|would you|do you recommend|recommend|recommended|good time to|bad time to|worth buying|worth selling|a buy|a sell|what would you do|what should i|can i|is it smart|good idea"),
  E("chance", 1, "chance|chances|probability|probabilities|probable|prob|odds|likelihood|likely|how likely|unlikely|possible|possibility"),
  E("above", 1, "beat|beats|beating|above|over|past|beyond|exceed|exceeds|exceeding|exceeded|greater than|more than|higher than|at least|no less than|no lower than|not less than|not lower than|not below|not under|north of|upwards of|or more|or higher|or above|or better|or greater|and up|and above|and higher|or over|breaks|break|breaks above|break above|clear|clears|top|tops|topping|cross|crosses|crossing|crosses above"),
  E("below", 1, "below|under|beneath|less than|fewer than|lower than|smaller than|at most|no more than|no higher than|not more than|not higher than|not above|not over|south of|or less|or lower|or below|or under|or worse|and below|and lower|breaks below|break below|crosses below|loses|lose|losing"),
  E("between", 1, "between|from|in the range|inside|in a range|range of|range"),
  E("outside", 1, "outside|outside of|out of the range"),
  E("within", 1, "within|inside of"),
  E("either", 1, "either way|up or down|down or up|higher or lower|above or below|below or above|in either direction|either direction|both ways|both directions|plus or minus|either side|in any direction"),
  E("touch", 1, "a shot at|shot at|hit|hits|hitting|touch|touches|touching|reach|reaches|reaching|get to|gets to|getting to|got to|tag|tags|make it to|makes it to|trade at|trades at|as high as|as low as|see|sees|go to|goes to|run to|runs to|up to|down to|back to|retest|retests"),
  E("stay", 1, "stay|stays|staying|hold|holds|holding|remain|remains|keep|keeps|never leave"),
  E("finish", 1, "finish|finishes|finishing|finished|close|closes|closing|closed|settle|settles|settling|end|ends|ending|ended|end up|ends up|expire|expires|expiring|land|lands|landing|end at|be at"),
  E("up", 1, "rise|rises|rising|rose|risen|rally|rallies|rallying|rallied|climb|climbs|climbing|climbed|gain|gains|gaining|gained|jump|jumps|jumping|jumped|pop|pops|popped|popping|rip|rips|ripping|ripped|moon|moons|mooning|surge|surges|surged|surging|soar|soars|soared|pump|pumps|pumping|pumped|go up|goes up|going up|gone up|went up|up|higher|green|bounce|bounces|bounced|recover|recovers|rebound|rebounds|advance|advances|spike|spikes|run up|upside|strengthen|appreciate"),
  E("down", 1, "fall|falls|falling|fell|fallen|drop|drops|dropping|dropped|sink|sinks|sank|crash|crashes|crashing|crashed|dip|dips|dipped|dipping|slide|slides|sliding|slid|slump|slumps|slumped|tumble|tumbles|tumbled|plunge|plunges|plunged|tank|tanks|tanked|tanking|dump|dumps|dumped|dumping|crater|craters|cratered|losing|lost|decline|declines|declined|declining|go down|goes down|going down|gone down|went down|down|lower|red|bleed|bleeds|bled|drill|drills|sell off|sells off|selloff|downside|weaken|decrease|decreases"),
  E("double", 1, "double|doubles|doubling"), E("halve", 1, "halve|halves|halving|cut in half"),
  E("move", 1, "move|moves|moving|swing|swings|swinging|travel|travels|range of motion"),
  E("strike", 1, "strike|strikes|level|price of|@"),
  E("worthless", 1, "worthless|expire worthless|expires worthless|out of the money|otm"), E("inmoney", 1, "in the money|itm|pay off|pays off|be profitable|print"),
  E("struct", 1, "straddle|straddles|strangle|strangles|spread|spreads|call spread|put spread|credit spread|debit spread|butterfly|butterflies|condor|condors|iron condor|iron condors|iron butterfly|collar|collars|calendar spread|diagonal|covered call|covered calls|cash secured put|cash secured puts|ratio spread|leap|leaps|structure|structures|strategy|strategies|hedge|hedges|hedging|protective put"),
  E("call", "C", "call|calls|c"), E("put", "P", "put|puts|p"),
  E("option", 1, "option|options|contract|contracts|premium|premiums"),
  E("measure", "dIv1d", "one day iv change|iv change|change in iv|vol change|rising iv|rising vol|rising volatility|iv rising|vol rising|volatility rising|iv up|vol up|volatility up|iv pop|iv spike|vol spike|iv spikes|iv jump|vol jump|iv movers|vol movers|volatility movers|iv crush|vol crush|falling iv|falling vol|falling volatility|iv falling|vol falling|volatility falling|iv down|vol down|volatility down"),
  E("measure", "dIv1w", "one week iv change|iv change this week|weekly iv change"),
  E("value", 1, "most expensive|least expensive|rich|richer|richest|cheap|cheaper|cheapest|expensive|dear|dearer|dearest|overpriced|underpriced|inexpensive|pricey|priciest|elevated|fairly priced|fair|high for|low for|costly|costliest"),
  E("low", 1, "least expensive|most negative|negative|low|lower|lowest|least|smallest|bottom|quietest|quiet|fewest|cheap|cheapest|underpriced|inexpensive|minimum|min|weakest|weak|calmest"),
  E("high", 1, "most positive|positive|high|highest|most|largest|biggest|top|greatest|expensive|most expensive|rich|richest|dearest|overpriced|elevated|maximum|max|heaviest|heavily|strongest|strong|wildest|leading|leaders|leader board|widest|best|priciest"),
  E("iv", "iv30", "iv|ivs|implied vol|implied vols|implied volatility|implied volatilities|vol|vols|volatility|volatilities|volatile|implieds|implied|iv30|vega risk"),
  E("measure", "ivp", "iv rank|iv percentile|ivr|volatility rank|vol rank|volatility percentile|vol percentile|percentile"),
  E("measure", "vrp", "variance risk premium|volatility risk premium|vol premium|volatility premium|vrp|implied over realised|implied over realized|implied less realised|implied less realized|implied versus realised|implied versus realized|implied vs realized|implied vs realised|implied against realised|implied against realized"),
  E("measure", "rv20", "realised|realized|realised vol|realized vol|realised volatility|realized volatility|rv|historical volatility|historical vol|hv"),
  E("measure", "ts", "term structure|term slope|inverted|backwardated|backwardation|contango"),
  E("measure", "si", "short interest|short squeeze|short squeezes|squeeze candidates|short squeeze candidates|short float|shorts|shorted|most shorted|heavily shorted|si|shorts outstanding|days to cover"),
  E("measure", "ins3m", "insider|insiders|insider buying|insiders buying|insider net buying|insider selling|insiders selling|insider trades|insider activity"),
  E("measure", "rvol", "relative volume|rel vol|rvol|unusual volume|volume|trading volume"),
  E("measure", "rsi", "rsi|relative strength|relative strength index|overbought|oversold"),
  E("measure", "mcap", "market cap|market caps|market value|market capitalisation|market capitalization|mcap|companies by size|by size|size of company"),
  E("measure", "sig", "typical day|typical days|normal day|normal days|usual day|normal range|usual move|normal move|ordinary day|typical daily move|typical move|typical moves|average daily move"),
  E("measure", "tilt", "flow tilt|tilt|call heavy|put heavy"),
  E("measure", "dDelta", "flow delta|directional delta"),
  E("measure", "erq", "beat their implied|beat its implied|beat the implied|exceed their implied|report moves over implied"),
  E("measure", "chg", "day change|daily change|change on the day|percent change"),
  E("gainers", "high", "up the most|rose the most|gained the most|jumped the most|up most|best today|best performers|top performers|best performing|top performing|outperformers|gainers|gainer|winners|winner|risers|advancers"), E("gainers", "low", "down the most|fell the most|dropped the most|lost the most|down most|worst today|biggest drops|worst performers|worst performing|losers|loser|fallers|decliners|laggards"),
  E("expected", 1, "expected move|expected moves|implied move|implied moves|priced move|priced moves|expected range|implied range|expected daily move|implied daily move|priced in|move is priced|how far|how much will|how much can|how much could|how big a move|how big of a move"),
  E("slot", "bmo", "before the open|before open|before the bell|before market open|before the market opens|pre market|premarket|bmo|in the morning|morning"), E("slot", "amc", "after the close|after close|after the bell|after hours|afterhours|after market|after the market closes|amc|in the evening|evening|afternoon"),
  E("wall", "call", "call wall|call walls"), E("wall", "put", "put wall|put walls"), E("wall", "flip", "gamma flip|zero gamma|flip|flip level"), E("wall", "pain", "max pain"),
  E("gamma", 1, "gamma|gex|gamma exposure|dealer gamma|dealers gamma|dealer|dealers|call wall|put wall|walls|wall|gamma flip|flip|zero gamma|max pain|pin|pinned|pinning|magnet|support|resistance|key levels|levels|long gamma|dealer hedging|dealer positioning|gamma strike|gamma strikes|biggest gamma strike|largest gamma strike|flip level"),
  E("shortgamma", 1, "gamma squeeze|gamma squeeze candidates|short gamma|negative gamma"),
  E("smile", 1, "smile|smiles|skew|skews|skewed|vol surface|volatility surface|surface|wings|risk reversal|risk reversals|25 delta|put skew|call skew|downside skew|upside skew"),
  E("partners", 1, "moves with|move with|moves like|move together|moves together|moving with|trade with|trades with|trades like|trade like|tracks|track|follows|correlated|correlated to|correlated with|correlation|correlations|correlates|related|related to|relations|peers|peer|similar|similar to|sympathy|sympathy plays|names like|stocks like|companies like|tickers like|partners|moving together"),
  E("report", 1, "report|reports|reporting|reported|earnings|earnings date|earnings report|earnings dates|results|quarterly results|er|eps|print date"),
  E("event", "cpi", "cpi|consumer prices|consumer price index|inflation|inflation report|inflation data"),
  E("event", "pce", "pce|core pce|personal consumption"), E("event", "ppi", "ppi|producer prices"),
  E("event", "payrolls", "payrolls|payroll|nonfarm|non farm|nfp|jobs report|jobs data|jobs number|employment report"),
  E("event", "fomc", "fomc|fed meeting|fed meetings|fed decision|rate decision|federal reserve|fed|powell|fed day|fomc meeting|rate cut|rate hike"),
  E("event", "gdp", "gdp|growth data"), E("event", "jobless", "jobless|jobless claims|claims|unemployment claims|initial claims"), E("event", "retail", "retail sales"),
  E("event", "ism", "ism|pmi|pmis"), E("event", "sentiment", "consumer confidence|consumer sentiment|michigan sentiment"), E("event", "housing", "housing starts|home sales|housing data|building permits"), E("event", "jolts", "jolts|job openings"),
  E("macro", 1, "macro|macro releases|macro calendar|macro data|economic releases|economic calendar|economic data|economic release|data releases|releases|economic|economy|calendar"),
  E("drug", 1, "fda|fda dates|fda date|fda decision|pdufa|pdufa dates|drug dates|drug|drugs|drug approval|clinical trial|trials|trial|catalyst|catalysts|biotech catalysts"),
  E("ledger", 1, "ledger|premium ledger|takers|taker|money lean|which way did the money lean|bought or sold|buying or selling|buyers or sellers|net buyers|net sellers|lean"),
  E("board", "both", "board|boards|the boards"), E("board", "up", "bullish board|long board|bullish names|bullish stocks|bullish list"), E("board", "down", "bearish board|short board|bearish names|bearish stocks|bearish list"),
  E("tide", 1, "money coming in|money coming in or out|money coming out|money leaving|money entering|money in or out|tide|market tide|risk on or risk off|risk on|risk off|risk on or off|risk appetite|sentiment|mood|net option premium"),
  E("sectors", 1, "by sector|per sector|each sector|sector by sector|rotation|rotating|where is money flowing|where is the money flowing|where is money going|where is the money going|wheres money going|wheres the money going|wheres money flowing|wheres the money flowing|money flowing|money going|money flow|money flows|sectors|sector|which sector|which sectors|sector rotation|sector flows|sector funds|sector etfs|industry groups"),
  E("market", 1, "the market|market|markets|stock market|the day|the session|equities|the indices|indices"),
  E("day", 1, "whats happening|what is happening|whats going on|what is going on|what happened|recap|wrap|roundup|summary|summarize|summarise|overview|brief|what matters|catch me up|whats new|what is new|what changed|whats changed|what has changed|anything changed|whats different"),
  E("mood", 1, "bullish|bearish"), E("score", "high", "strongest score|highest score|best score|top score|top scores|strongest scores"), E("score", "low", "weakest score|lowest score|worst score|weakest scores"),
  E("greek", "delta", "delta|deltas"), E("greek", "gamma", "gamma"), E("greek", "theta", "theta|theta decay|time decay|decay"), E("greek", "vega", "vega"), E("beta", 1, "beta|betas"),
  E("flow", 1, "buyers|buyer|sellers|seller|unusual|unusual activity|unusual flow|flow|flows|flagged|flag|flags|flagged flow|sweep|sweeps|block trades|blocks|whale|whales|net premium|bets|bet|big trades|big orders|orders|activity|options activity|most active|most active options|active options|put trades|call trades|option trades|options trades|trades|positioning|bought|buying|sold|selling|traded|options flow|option flow|call buying|put buying|call flow|put flow"),
  E("moved", 1, "moved|movers|mover|biggest movers|big movers|outliers|outlier|moved the most|moving the most"),
  E("notes", 1, "the neuron saying|neuron saying|the neuron says|neuron says|neuron|the neuron|live read|live reads|neurons notes"),
  E("waterfall", 1, "waterfall|strong cluster|strong clusters|informed flow|informed|suspicious|ahead of the news|before the news"),
  E("price", 1, "priced|pricing|quoted|cost|costs|price|prices|quote|chart|charts|candles|candlesticks|trading|worth|last price|price and levels|having a good day|having a bad day|good day|bad day"),
  E("all", 1, "everything|details|detail|full picture|run down|rundown|about|coming up|usually|typically|normally|generally"),
  E("define", 1, "what is|whats|what are|what does|what do|define|definition|definition of|meaning|meaning of|mean|means|explain|explained|how is it computed|how is it calculated|stand for|stands for"),
  E("wide", 1, "names|name|stocks|stock|tickers|ticker|companies|company|shares|anything|anyone|everyone|who|which|whole market|across the market|universe|candidates"),
  E("compare", 1, "compare|compared|comparing|comparison|versus|vs|against|side by side|next to|relative to"),
  E("new", 1, "new|changes|changed|change|latest"),
  E("lead", 1, "lead|leads|led|leading|lag|lags|lagging|lagged|outperform|outperforms|outperforming|underperform|underperforms|underperforming|winning"),
  E("steep", 1, "steep|steeper|steepest|flat"),
]);

export const TAG_TEXT = (() => {
  const out = [];
  for (const e of LEXICON) for (const p of e.list) out.push({ tag: e.tag, val: e.val, words: p.split(" ") });
  return out;
})();

export const EVENT_SAID = Object.freeze({ cpi: "CPI", pce: "PCE", ppi: "PPI", payrolls: "payrolls", fomc: "Fed meeting", gdp: "GDP", jobless: "jobless claims", retail: "retail sales", ism: "ISM", sentiment: "consumer sentiment", housing: "housing", jolts: "job openings" });

export const SECTOR_NAMES = Object.freeze(["Technology", "Communication Services", "Consumer Cyclical", "Consumer Defensive", "Financial Services", "Healthcare", "Industrials", "Energy", "Basic Materials", "Utilities", "Real Estate"]);
export const SECTOR_PARTS = new Set("software|semis|semi|semiconductor|semiconductors|chipmakers|chip makers|chips|telecom|telecoms|media|retail|retailers|autos|automakers|bank|banks|bank stocks|insurers|brokers|biotech|biotechs|pharma|pharmaceuticals|drugmakers|drug makers|airlines|defense stocks|defence stocks|railroads|oil stocks|oil and gas|gas producers|drillers|miners|mining|chemicals|metals".split("|"));
export const SECTOR_WORDS = Object.freeze([
  ["Technology", "technology|tech|software|semis|semi|semiconductor|semiconductors|chipmakers|chip makers|chips|tech stocks"], ["Communication Services", "communication services|communications|telecom|telecoms|media"],
  ["Consumer Cyclical", "consumer cyclical|cyclicals|cyclical|consumer discretionary|discretionary|retail|retailers|autos|automakers"], ["Consumer Defensive", "consumer defensive|defensives|staples|consumer staples"],
  ["Financial Services", "financial services|financials|financial|bank|banks|bank stocks|insurers|brokers"], ["Healthcare", "healthcare|health care|biotech|biotechs|pharma|pharmaceuticals|drugmakers|drug makers"],
  ["Industrials", "industrials|industrial|airlines|defense stocks|defence stocks|railroads"], ["Energy", "energy|oil stocks|oil and gas|gas producers|drillers"],
  ["Basic Materials", "basic materials|materials|miners|mining|chemicals|metals"], ["Utilities", "utilities|utility"], ["Real Estate", "real estate|reits|reit"],
].map(([name, text]) => Object.freeze({ name, list: Object.freeze(phrases(text)) })));

export const MONTH_SESSIONS = 21;
export const HORIZONS = Object.freeze([1, 5, 10, MONTH_SESSIONS]);
