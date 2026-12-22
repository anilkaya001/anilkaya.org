import { MARKET_KINDS, MARKET_TITLES, SAY } from "../../shared/flows-market-dossier.js";

export const UNITS = Object.freeze({
  "index.day": ["move", "Nasdaq 100"], "index.times": ["times", "Nasdaq 100's move over its usual day"], "index.since": ["text", "Nasdaq 100, when it last moved this far"], "index.spyDay": ["move", "SPY, the S&P 500 fund"], "index.spyTimes": ["times", "SPY's move over its usual day"],
  "index.smallDay": ["move", "IWM, the small-company fund"], "index.sizeGap": ["points", "Small companies' day less large companies'"], "index.sizeTimes": ["times", "The small-company gap over its usual size"],
  "breadth.up": ["share", "Share of 300 stocks that rose", 0.5], "breadth.down": ["share", "Share of 300 stocks that fell", 0.5], "breadth.equal": ["move", "The average stock, every name counted the same"], "breadth.cap": ["move", "The average stock, weighted by market value"],
  "breadth.five": ["share", "Share of the value gained that five names carried", 0.22], "breadth.fiveCap": ["share", "Market value held by the five names that carried most"], "breadth.lead": ["name", "The name that carried the most of the gain"], "breadth.leadShare": ["share", "Its share of the value gained", 0.05], "breadth.leadDay": ["move", "Its day"],
  "funds.spySum": ["usd", "SPY shares created or redeemed over 20 sessions"], "funds.spyPlace": ["sd", "SPY's fund money over 20 sessions, against its own year"], "funds.qqqSum": ["usd", "QQQ shares created or redeemed over 20 sessions"], "funds.qqqPlace": ["sd", "QQQ's fund money over 20 sessions, against its own year"], "funds.iwmSum": ["usd", "IWM shares created or redeemed over 20 sessions"], "funds.iwmPlace": ["sd", "IWM's fund money over 20 sessions, against its own year"],
  "tide.net": ["usd", "Net option premium: calls less puts, by side of the quote"], "tide.year": ["pctile", "Net option premium against its past year", 0.5], "tide.since": ["text", "When net premium was last this far out"], "tide.agree": ["share", "Days net premium and the index had the same sign", 0.5], "tide.low": ["usd", "Net premium at its session low"], "tide.lowAt": ["text", "When net premium was lowest"], "tide.high": ["usd", "Net premium at its session high"], "tide.highAt": ["text", "When net premium was highest"], "tide.range": ["share", "Where it stands in its session range", 0.5], "tide.run": ["usd", "Net premium's run"], "tide.runTimes": ["times", "That run over a middling close"],
  "vol.median": ["points", "Median change in 30-day implied volatility"], "vol.up": ["share", "Share of stocks whose implied volatility rose", 0.5], "vol.down": ["share", "Share of stocks whose implied volatility fell", 0.5], "vol.spy": ["level", "SPY's 30-day implied volatility"], "vol.past": ["level", "SPY's realised volatility over the past month"], "vol.premium": ["points", "SPY's implied volatility less the past month's realised"], "vol.slope": ["points", "SPY's 90-day implied volatility less its 30-day"],
  "dealers.spyGamma": ["money", "SPY's dealers' gamma"], "dealers.spyFlip": ["price", "SPY's gamma flip: where dealer gamma changes sign"], "dealers.spyGap": ["usual", "SPY's close against its gamma flip, in usual days"], "dealers.expiry": ["text", "SPY's next large expiry"], "dealers.roll": ["share", "Share of SPY's gamma in its next large expiry"],
  "sectors.best": ["name", "Best sector"], "sectors.bestDay": ["move", "Its stocks"], "sectors.worst": ["name", "Worst sector"], "sectors.worstDay": ["move", "Its stocks"], "sectors.spread": ["points", "Best sector less the worst"], "sectors.turn": ["name", "The largest sector whose premium went against its stocks"], "sectors.turnNet": ["usd", "Its net option premium"], "sectors.turnDay": ["move", "Its stocks"], "sectors.turnShare": ["share", "Its share of all sectors' net premium"],
  "flagged.five": ["share", "Five names' share of the flagged premium"], "flagged.lead": ["name", "The name with the most flagged premium"],
  "groups.lead": ["name", "The group that moved furthest from the market"], "groups.leadDay": ["move", "The furthest group's average day"], "groups.leadTimes": ["times", "The furthest group's gap over a member's usual day"],
  "boards.turned": ["share", "Scored names that changed side overnight"],
  "calendar.release": ["name", "The next major release"], "calendar.releaseAt": ["text", "When CPI inflation is due"], "calendar.releaseIn": ["sessions", "Sessions until CPI inflation"], "calendar.report": ["name", "The largest report in the days ahead"], "calendar.reportAt": ["text", "When the largest report comes"], "calendar.reportMove": ["priced", "The move options price for it"],
});

export const PLAIN = Object.freeze({
  "index.day": 0.001, "index.times": 0.1, "index.spyDay": 0.001, "index.spyTimes": 0.1, "index.smallDay": 0.001, "index.sizeGap": 0.05, "index.sizeTimes": 0.1,
  "breadth.up": 0.51, "breadth.down": 0.48, "breadth.equal": 0.0005, "breadth.cap": 0.001, "breadth.five": 0.3, "breadth.fiveCap": 0.22, "breadth.lead": "SYA101", "breadth.leadShare": 0.08, "breadth.leadDay": 0.004,
  "funds.spySum": 1.2e9, "funds.spyPlace": 0.2, "funds.qqqSum": -4e8, "funds.qqqPlace": -0.3,
  "tide.net": 4e7, "tide.year": 0.55, "tide.agree": 0.8, "tide.low": -3e7, "tide.lowAt": "17:40 TRT", "tide.high": 6e7, "tide.highAt": "21:05 TRT", "tide.range": 0.6, "tide.run": 7e7, "tide.runTimes": 0.3,
  "vol.median": 0.05, "vol.up": 0.51, "vol.down": 0.47, "vol.spy": 0.15, "vol.past": 0.14, "vol.premium": 1, "vol.slope": 1.5,
  "sectors.best": "Energy", "sectors.bestDay": 0.004, "sectors.worst": "Utilities", "sectors.worstDay": -0.003, "sectors.spread": 0.7, "calendar.release": "CPI inflation", "calendar.releaseAt": "Wednesday at 16:30 TRT", "calendar.releaseIn": 3,
});

export function mini(over = {}, { slot = "night", label = "Nasdaq 100", session = "2026-12-18", older = [], grade = 2 } = {}) {
  const values = { ...PLAIN, ...over }, packets = {};
  for (const kind of MARKET_KINDS) {
    const facts = Object.entries(values).filter(([id, v]) => id.startsWith(kind + ".") && v !== null && v !== undefined).map(([id, v]) => {
      const [unit, said, ref] = UNITS[id], abs = id === "dealers.spyGamma";
      return { k: id.slice(kind.length + 1), label: abs ? "SPY's dealers are " + (v > 0 ? "long" : "short") + " gamma" : said, v, unit, display: abs ? SAY.money(Math.abs(v)) : SAY[unit](v), grade: (over.grades && over.grades[id]) || grade, note: null, ...(ref !== undefined ? { ref: over.refs && over.refs[id] !== undefined ? over.refs[id] : ref } : {}) };
    });
    packets[kind] = { id: kind, kind, title: MARKET_TITLES[kind], status: facts.length ? "ok" : "withheld", session: kind === "funds" || older.includes(kind) ? "2026-12-17" : session, asOf: null, usable: true, facts, withheld: [], ...(facts.length ? {} : { reason: "not stored" }) };
  }
  const art = { funds: [["SPY", 20, 1200], ["QQQ", -30, -400]], index: { label, bp: [1, 2, 3] }, breadth: { n: 300, up: values["breadth.up"], bp: [-9, 0, 9] }, five: { way: 1, rows: [["SYA101", 0.2, 0.05]] }, tide: { year: [1, 2, 3], t0: session + "T14:30:00Z", path: [[0, 1], [5, 2]] }, iv: { n: 300, up: 0.5, pts: [-1, 0, 1] }, term: [{ t: "SPY", x: [30, 90], iv: [150, 160] }], gamma: [{ t: "SPY", px: 1, flip: 1, x: [1], g: [1] }], sectors: [["Energy", 40, 1, 0.1]], groups: [["SYA101", 9, 10]], calendar: [{ d: session, r: null, e: [] }] };
  return { v: 1, session, slot, generatedAt: null, order: MARKET_KINDS, label, packets, art, print: "00000000" };
}
