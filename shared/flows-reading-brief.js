const escaped = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const list = (...parts) => Object.freeze(parts.join(" ").split(/\s+/).filter(Boolean));

export const BRIEF = Object.freeze({
  identity: Object.freeze({ first: list("name industry sector mcap beta"), skip: list("exchange country currency issueType shares adv30 hasOptions hasDividend") }),
  price: Object.freeze({
    first: list("live last change r5 r21 sma50 offHigh week52Pos rvol rv20 rsi bb adx atr r63 r126 r252 hi52 lo52"),
    skip: list("volume r42"),
  }),
  options: Object.freeze({
    first: list("state flow premium invalidation horizon stateTarget direction nearest.level nearest.price nearest.gap",
      "engine.level.callWall engine.level.putWall engine.level.flip engine.level.maxPain engine.gex.book",
      "engine.iv.cm.30 engine.iv.pctile.30.1y engine.vrp.rel.21 engine.rv.cc.21 engine.skew.rr25.30 engine.skew.rr25.30.pct engine.term.slope.30_90 engine.term.slope.30_90.exEvent",
      "engine.move.event engine.move.event.hist.medianAbs engine.move.event.ratio priced.window priced.move priced.down priced.up priced.low priced.high",
      "f.variation f.displacement f.gamma f.surface f.path f.aggressor f.oiDeltas f.topContracts f.volContext f.calendar f.charm f.vanna"),
    skip: list("tier code noTrade f.standing f.levels f.pricedMove f.state f.context f.congress f.garch f.exposure f.marketRank f.darkpool f.deltaExposure",
      "engine.iv.cm.7 engine.iv.cm.90 engine.iv.rank.1y engine.term.front.7_30 engine.skew.bf25.30 engine.carry.implied",
      "engine.garch.avg.21 engine.garch.halfLife engine.garch.grade engine.vrp.var.21 engine.vrp.vol.21 engine.vrp.trailing.21 engine.level.magnet",
      "engine.level.flip.count engine.level.strikeSumCrossing engine.level.flowPeakLong engine.level.flowPeakShort engine.gex.flow engine.event.days engine.event.confirmed"),
    drop: /^engine\.move\.mad\./,
  }),
  events: Object.freeze({
    first: list("next sessions when impliedMove eventPremium dividend.next dividend.expected"),
    skip: list("confirmed macroCount benchmarkMove dividend.last dividend.cadence dividend.history split.last split.history"),
  }),
  earnings: Object.freeze({
    first: list("next.priced react.medianMove react.medianExpected react.ratio react.beat move.q1 eps.last eps.surprise eps.beats move.q2 move.q3 move.q4 react.drift"),
    skip: list("react.n eps.quarters erq im5 im30 vrpPost"),
  }),
  news: Object.freeze({ first: list("count24h major24h count7d"), skip: list("") }),
  flow: Object.freeze({
    first: list("strip.net strip.lean strip.ncp strip.npp strip.pcr alerts.count alerts.premium alerts.callPremium alerts.putPremium alerts.askShare alerts.sidedShare alerts.sweeps alerts.largest"),
    skip: list("dark.prints dark.print1 dark.print2 dark.print3"),
  }),
  positioning: Object.freeze({
    first: list("short.pctFloat short.dtc borrow.fee shortVolume.ratio shortVolume.z insider.net insider.buyCount insider.sellCount insider.cluster inst.change inst.share congress.buys congress.sells congress.lag"),
    skip: list("short.shares short.float borrow.available borrow.hardToBorrow inst.holders inst.up inst.down congress.total insider.buys insider.sells"),
  }),
  analysts: Object.freeze({
    first: list("ratings.firms ratings.buy ratings.hold ratings.sell target.median target.upside target.high target.low changes.up changes.down ratings.buyShare"),
    skip: list("target.n target.mean profile.target"),
  }),
  fundamentals: Object.freeze({
    first: list("revenue revenue.yoy margin.operating margin.net ttm.growth ttm.fcf ttm.fcfMargin pe priceToSales netDebt margin.gross netIncome ttm.revenue"),
    skip: list("revenue.qoq margin.ebitda currentRatio shares peg debtToEquity cash debt equity ttm.ocf"),
  }),
  peers: Object.freeze({
    first: list("vsSector tilt sectorTilt pct.iv30 pct.vrp pct.gexAdv pct.si ivp.30 etf.change etf.lean capRank"),
    skip: list("sector etf.count etf.top etf.shares etf.net ivp.curve pct.ts"),
  }),
  macro: Object.freeze({ first: list("tide.net tide.direction curve.front curve.slope corr.SPY zeroDte.share"), skip: list("etf.SPY etf.QQQ etf.IWM") }),
});

const RANK = Object.freeze(Object.fromEntries(Object.entries(BRIEF).map(([kind, b]) => [kind, new Map(b.first.map((k, i) => [k, i]))])));
const SKIP = Object.freeze(Object.fromEntries(Object.entries(BRIEF).map(([kind, b]) => [kind, new Set(b.skip)])));

export function briefSkips(kind, k) {
  if (!Object.hasOwn(BRIEF, kind)) return false;
  return SKIP[kind].has(k) || Boolean(BRIEF[kind].drop && BRIEF[kind].drop.test(k));
}

export function briefFacts(kind, facts) {
  if (!Array.isArray(facts) || !Object.hasOwn(BRIEF, kind)) return facts;
  const rank = RANK[kind];
  const last = rank.size;
  return facts.filter((f) => f && !briefSkips(kind, f.k))
    .map((f, i) => ({ f, i, at: rank.has(f.k) ? rank.get(f.k) : last }))
    .sort((a, b) => a.at - b.at || a.i - b.i)
    .map((x) => x.f);
}

export function briefDossier(dossier) {
  if (!dossier || typeof dossier !== "object" || !dossier.packets || typeof dossier.packets !== "object") return dossier;
  const packets = {};
  for (const kind of Object.keys(dossier.packets)) {
    const p = dossier.packets[kind];
    if (!p || !Array.isArray(p.facts)) { packets[kind] = p; continue; }
    const facts = briefFacts(kind, p.facts);
    const holds = facts.length > 0 || (Array.isArray(p.text) && p.text.length > 0);
    packets[kind] = { ...p, facts, withheld: holds ? [] : p.withheld };
  }
  return { ...dossier, packets };
}

const MONTHS = Object.freeze(["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"]);

export function proseDates(text) {
  return String(text).replace(/\b(\d{4})-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])\b/g, (m, y, mo, d) => Number(d) + " " + MONTHS[Number(mo) - 1] + " " + y);
}

export function ordinal(value) {
  const n = Math.round(value);
  const tail = Math.abs(n) % 100;
  return n + (tail >= 11 && tail <= 13 ? "th" : ["th", "st", "nd", "rd"][Math.abs(n) % 10] || "th");
}

export function prosePercentile(value) {
  return typeof value === "number" && value >= 0 && value <= 1 ? ordinal(value * 100) + " percentile" : null;
}

export function proseIndustry(text) {
  const t = String(text).trim();
  if (!t || t !== t.toUpperCase() || !/[A-Z]{3}/.test(t)) return t;
  const low = t.toLowerCase().replace(/\bit\b/g, "IT").replace(/\breit\b/g, "REIT").replace(/\breits\b/g, "REITs");
  return low.charAt(0).toUpperCase() + low.slice(1);
}

const SIGNED = /^([+\u2212-])(\$?\d.*)$/s;
const LINK = "(?:\\s+(?:by|about|some|another|a further|roughly|nearly))?\\s*$";
const FELL = new RegExp("\\b(?:down|lower|fell|falls|fallen|falling|lost|loses|losing|dropped|drops|dropping|slid|slides|sliding|sank|declined|declines|declining|decline of|drop of|fall of|loss of|slide of|shrank|slipped|slips|slipping|eased|eases|easing|retreated|sold|sell|selling|shed|cut|cuts|cutting|trimmed|trims|reduced|lags|lagging|trails|trailing)" + LINK, "i");
const ROSE = new RegExp("\\b(?:up|higher|rose|rises|risen|rising|gained|gains|gaining|climbed|climbs|climbing|advanced|advances|jumped|jumps|rallied|rallies|grew|grows|growing|growth of|gain of|rise of|rally of|jump of|firmed|bought|buy|buying|added|adding|leads|leading)" + LINK, "i");
const UNDER = /^\s+(?:below|beneath|lower|behind|under (?:its|the|modelled|spot))\b/i;
const OVER = /^\s+(?:above|higher|ahead|over (?:its|the 5|modelled|spot))\b/i;

export const RELATIVE = Object.freeze({
  "price.sma50": Object.freeze({ up: "How far the close sits above its 50-day average", down: "How far the close sits below its 50-day average" }),
  "price.offHigh": Object.freeze({ up: "How far the last price sits above the 52-week high", down: "How far the last price sits below the 52-week high" }),
  "analysts.target.upside": Object.freeze({ up: "How far the analysts' median price objective sits above the last price", down: "How far the analysts' median price objective sits below the last price" }),
  "options.engine.vrp.rel.21": Object.freeze({ up: "How far implied volatility sits above modelled realised volatility, so options are dear", down: "How far implied volatility sits below modelled realised volatility, so options are cheap" }),
  "peers.vsSector": Object.freeze({ up: "How far its option-flow tilt sits above its sector's", down: "How far its option-flow tilt sits below its sector's" }),
});

export const FLIPPED = Object.freeze({
  "options.engine.skew.rr25.30": Object.freeze({ up: "How much dearer 25-delta puts are than calls, 30 days", down: "How much dearer 25-delta calls are than puts, 30 days" }),
  "positioning.insider.net": Object.freeze({ up: "Net insider buying on the open market", down: "Net insider selling on the open market" }),
});

export function directed(id, value, display) {
  const said = Object.hasOwn(RELATIVE, id) ? RELATIVE[id] : Object.hasOwn(FLIPPED, id) ? FLIPPED[id] : null;
  if (!said || typeof value !== "number" || !Number.isFinite(value) || value === 0) return null;
  const bare = String(display).trim().replace(/^[+\u2212-]/, "");
  return { label: value < 0 ? said.down : said.up, display: id === "options.engine.skew.rr25.30" ? bare.replace(/%(?: annualised)?$/, " volatility points") : bare };
}

const AGAINST = /^\s+(?:against|versus|vs\.?|relative to|compared with|compared to|from|over)\s+/i;

export function agreeSign(display, before, after, id = "", value = null) {
  const said = String(display);
  const b = String(before);
  const a = String(after);
  const same = { display: said, after: a, clash: null };
  const way = Object.hasOwn(RELATIVE, id) && typeof value === "number" && value !== 0 ? (value < 0 ? "\u2212" : "+") : "";
  const m = SIGNED.exec(/^[+\u2212-]/.test(said) ? said : way + said);
  if (!m) return same;
  const minus = m[1] !== "+";
  const fell = FELL.test(b);
  const rose = ROSE.test(b);
  const down = fell || (!rose && UNDER.test(a));
  const up = rose || (!fell && OVER.test(a));
  if (down === up) {
    const link = !down && Object.hasOwn(RELATIVE, id) ? AGAINST.exec(a) : null;
    return link ? { display: m[2], after: (minus ? " below " : " above ") + a.slice(link[0].length), clash: null } : { ...same, display: way + said.replace(/^[+\u2212-]/, way ? "" : "$&") };
  }
  if (down !== minus) return { ...same, clash: (down ? "down" : "up") + " " + said };
  return { display: m[2], after: a, clash: null };
}

const WORD_ONLY = /^[A-Za-z][A-Za-z -]*$/;

export function echoesBefore(display, before) {
  const said = String(display).trim();
  if (!WORD_ONLY.test(said)) return null;
  const m = new RegExp("\\b" + escaped(said) + "\\b([^.!?;,]{0,14})$", "i").exec(String(before));
  if (!m) return null;
  const tail = m[1];
  return /^\s*(?:(?:at|as|of|with|is|on|a|the)\s*)*$/i.test(tail) ? String(before).slice(0, String(before).length - tail.length) : null;
}

export function proseMoney(text) {
  return String(text).replace(/\$(\d{4,})(\.\d+)?\b/g, (m, whole, rest) => "$" + whole.replace(/\B(?=(\d{3})+$)/g, ",") + (rest || ""));
}

export function dropEcho(display, after) {
  const words = String(display).trim().split(/\s+/);
  const rest = String(after);
  const unit = /^-(day|session)\b/i.exec(rest);
  if (unit && words.length > 1 && new RegExp("^" + unit[1] + "s?$", "i").test(words[words.length - 1])) {
    return { display: words.slice(0, -1).join(" "), after: rest };
  }
  for (let n = Math.min(3, words.length - 1); n >= 1; n--) {
    const tail = words.slice(-n).join(" ");
    if (!/[A-Za-z]/.test(tail)) continue;
    const m = new RegExp("^[\\s-]+" + escaped(tail) + "\\b", "i").exec(rest);
    if (m) return { display: String(display), after: rest.slice(m[0].length) };
    const of = new RegExp("^\\s+(?:of|per|in)\\s+" + escaped(tail) + "\\b", "i").exec(rest);
    if (of) return { display: String(display), after: rest.slice(of[0].length) };
    const far = new RegExp("^([^.!?;,{}]{1,28}?)[\\s-]+" + escaped(tail) + "\\b", "i").exec(rest);
    if (n > 1 && far) return { display: String(display), after: far[1] + rest.slice(far[0].length) };
  }
  return { display: String(display), after: rest };
}
