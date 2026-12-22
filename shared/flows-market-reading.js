import { agreeSign, dropEcho, echoesBefore } from "./flows-reading-brief.js";
import { daySaid, weekdaySaid } from "./flows-day-story.js";
import { GAMMA_FACTS, MARKET_DEALER_NOTE, MARKET_KINDS, MARKET_TITLES, lateSaid, marketIndex, marketReady, marketUnknown } from "./flows-market-dossier.js";
import { INDEX_SAID, LINES, LIVE_NAMES, duetOf, fundMoved, fundSaid, gammaKept, heldTensions, heldThemes, marketReader, ofWhom, sidesAgree, smallDay, themeOf, thesisOf } from "./flows-market-themes.js";
import { oftenOf, pastOn } from "./flows-market-often.js";

export const MARKET_READING = Object.freeze({
  v: 1, thesisWords: 18, sentenceWords: 14, points: 3, watch: 2, unknown: 4, odd: 0.2, stands: 0.5,
  capBytes: 12288,
});

const SLOT = /\{\{\s*([A-Za-z][A-Za-z0-9_.]*)(~?)\s*\}\}/;
const obj = (v) => (v !== null && typeof v === "object" && !Array.isArray(v) ? v : {});
const list = (v) => (Array.isArray(v) ? v : []);
const clamp = (v) => Math.max(0, Math.min(1, v));
const cap = (t) => (t ? t[0].toUpperCase() + t.slice(1) : t);

export const slotsOf = (raw) => [...String(raw).matchAll(new RegExp(SLOT.source, "g"))].map((m) => m[1]);

function signedFor(display, before, after, id, value) {
  const tiny = /^([+\u2212-])<(\S.*)$/.exec(display);
  if (!tiny) return agreeSign(display, before, after, id, value);
  const s = agreeSign(tiny[1] + tiny[2], before, after, id, value);
  return { ...s, display: /^[+\u2212-]/.test(s.display) ? s.display[0] + "<" + s.display.slice(1) : "<" + s.display };
}

export function fillRaw(raw, index, shown = null) {
  const marks = [];
  let out = "", rest = String(raw);
  for (let m = SLOT.exec(rest); m; m = SLOT.exec(rest)) {
    out += rest.slice(0, m.index);
    const id = m[1], f = index.get(id), after = rest.slice(m.index + m[0].length);
    if (!f || (shown && !shown.has(id))) return { ok: false, why: "slot", detail: id };
    const echo = echoesBefore(f.display, out);
    if (echo !== null) {
      marks.push([echo.length - f.display.length, echo.length, id]);
      out = echo;
      rest = after;
      continue;
    }
    const signed = m[2] ? { display: f.display.replace(/^[+\u2212-]/, ""), after } : signedFor(f.display, out, after, id, f.v);
    if (signed.clash) return { ok: false, why: "sign", detail: id + ": " + signed.clash };
    const said = dropEcho(signed.display, signed.after);
    marks.push([out.length, out.length + said.display.length, id]);
    out += said.display;
    rest = said.after;
  }
  const text = (out + rest).replace(/(^|[.!?] )([a-z])/g, (_, a, b) => a + b.toUpperCase());
  return /\{\{|\}\}/.test(text) ? { ok: false, why: "slot", detail: "a slot that is not an id" } : { ok: true, text, marks };
}

const PICTURES = Object.freeze([
  [/^index\./, "index"],
  [/^breadth\.(?:five|fiveCap|fiveChance|fivePlace|lead|leadShare|leadDay|leadChance|leadPlace)$/, "five"], [/^breadth\./, "breadth"],
  [/^funds\./, "funds"], [/^tide\.(?:low|lowAt|high|highAt|range|run|runTimes)$/, "path"], [/^tide\./, "tide"],
  [/^vol\.(?:median|up|down|usual|extra)$/, "iv"], [/^vol\.corr/, "corr"], [/^vol\./, "term"],
  [/^dealers\.(?:expiry|roll)$/, "roll"], [/^dealers\.qqq/, "gammaq"], [/^dealers\./, "gamma"],
  [/^sectors\./, "sectors"], [/^flagged\./, "flagged"], [/^groups\./, "groups"], [/^boards\./, "boards"], [/^rates\./, "rates"], [/^calendar\./, "calendar"],
]);

const ART_OF = Object.freeze({ index: "index", breadth: "breadth", five: "five", funds: "funds", path: "tide", tide: "tide", iv: "iv", term: "term", gamma: "gamma", gammaq: "gamma", sectors: "sectors", rates: "rates", flagged: "flagged", groups: "groups", calendar: "calendar", corr: null, boards: null, roll: null });

export const pictureOf = (id) => { const hit = PICTURES.find(([re]) => re.test(id)); return hit ? hit[1] : null; };

const ALSO = Object.freeze({ path: /^tide\.net$/, breadth: /^index\.day$/, sectors: /^index\.day$/, iv: /^breadth\.n$/ });
export const covers = (picture, id) => pictureOf(id) === picture || Boolean(ALSO[picture] && ALSO[picture].test(id));

const bookOf = Object.freeze({ gamma: "SPY", gammaq: "QQQ" });
export const drawn = (picture, art) => {
  const a = obj(art), key = ART_OF[picture];
  if (picture === "corr") return true;
  if (!key || !a[key]) return false;
  return picture === "path" ? list(a.tide.path).length > 1 : bookOf[picture] ? list(a.gamma).some((r) => r.t === bookOf[picture]) : true;
};

export function chooseArt(cites, art, wanted = null) {
  if (wanted && drawn(wanted, art)) return wanted;
  const seen = [...new Set(cites.map(pictureOf))].filter((p) => p && drawn(p, art)), votes = new Map(seen.map((p) => [p, cites.filter((id) => covers(p, id)).length]));
  const ranked = [...votes].sort((a, b) => b[1] - a[1] || Number(a[0] === "index") - Number(b[0] === "index"));
  return ranked.length ? ranked[0][0] : null;
}

const way = (v, up, down) => (v > 0 ? up : down);
const moved = (v) => way(v, "rose", "fell"), gained = (v) => way(v, "gained", "lost");
const The = "The Nasdaq 100", the = INDEX_SAID;
const span = (v, line, wide) => clamp((v - line) / wide);

const RATES = Object.freeze({ note: ["ten-year notes", "their"], bond: ["Treasury bonds", "their"], crude: ["crude", "its"], gold: ["gold", "its"], euro: ["the euro", "its"], yen: ["the yen", "its"] });

export const TELL = Object.freeze({
  index: (g) => {
    const day = g.v("index.day"), times = g.v("index.times"), since = g.said("index.since"), spy = g.v("index.spyDay"), small = g.v("index.smallDay");
    if (day === null) return null;
    const flat = Math.abs(day) < LINES.little, first = flat ? The + " was little changed at {{index.day}}." : The + " " + moved(day) + " {{index.day}}" + (since ? ", {{index.since}}." : times === null ? "." : ", {{index.times}} its usual day.");
    const named = [["SPY", spy, "spyDay"], ["small companies", small, "smallDay"]].filter(([, v]) => v !== null && v !== 0), [a, b] = named;
    const second = !a ? null : cap(a[0]) + " " + moved(a[1]) + " {{index." + a[2] + "}}" + (!b ? "." : a[1] > 0 === b[1] > 0 ? " and " + b[0] + " {{index." + b[2] + "~}}." : " while " + b[0] + " " + moved(b[1]) + " {{index." + b[2] + "}}.");
    return { say: [first, second], pic: "index", odd: Math.max(since ? 0.7 : 0, span(times ?? 0, LINES.usual, 2)), head: flat ? null : the + " " + moved(day) + " {{index.day}}" + (since ? ", {{index.since}}" : times === null ? "" : ", {{index.times}} its usual day") };
  },
  breadth: (g, { alone = false } = {}) => {
    const up = g.v("breadth.up"), down = g.v("breadth.down"), equal = g.v("breadth.equal"), day = g.v("index.day"), since = g.said("breadth.since"), wide = g.v("breadth.wider");
    if (up === null || down === null) return null;
    const side = day === null || Math.abs(day) < LINES.little ? 0 : Math.sign(day), doubt = (side > 0 && up <= LINES.narrow) || (side < 0 && up >= LINES.most), most = doubt || (side === 0 ? up >= down : side > 0), share = most ? "{{breadth.up}} " : "{{breadth.down}} ", verb = most ? " rose" : " fell";
    const top = up >= down === most, rare = !doubt && top && !since && wide !== null && wide >= LINES.odd;
    const first = doubt ? (side > 0 ? "Only " + share + ofWhom(g) + " rose with " + the + "." : share + ofWhom(g) + " rose while " + the + " fell.")
      : share + ofWhom(g) + verb + (rare ? ", more than on {{breadth.wider}} of days." : (side ? " with " + the : "") + (since && top ? ", {{breadth.since}}." : "."));
    const known = equal !== null, still = known && Math.abs(equal) < LINES.speck, who = rare ? The : "It", one = "the average " + g.one, own = !known ? null : still ? cap(one) + " hardly moved." : cap(one) + " " + gained(equal) + " {{breadth.equal}}.";
    const second = side === 0 || alone ? own : who + " " + gained(day) + " {{index.day}}" + (!known ? "." : still ? ", and " + one + " hardly moved." : equal > 0 === day > 0 ? ", and " + one + " {{breadth.equal~}}." : ", while " + one + " " + gained(equal) + " {{breadth.equal}}.");
    return { say: [first, second], cites: still ? ["breadth.equal"] : [], pic: "breadth", odd: Math.max(span(Math.abs(Math.max(up, down) - 0.5), 0.05, 0.35), since ? 0.6 : 0, wide === null ? 0 : span(wide, LINES.odd, 0.4)), head: share + ofWhom(g) + verb };
  },
  five: (g) => {
    const p = g.v("breadth.fivePlace"), q = g.v("breadth.leadPlace"), day = g.v("breadth.leadDay");
    if (!sidesAgree(g) || p === null || q === null || Math.max(p, q) < LINES.chance) return null;
    const what = " of all the value " + gained(day);
    return { say: q >= LINES.chance ? ["{{breadth.lead}} " + moved(day) + " {{breadth.leadDay}} and made {{breadth.leadShare}}" + what + ".", "By chance the first name makes {{breadth.leadChance}}."] : ["Five names made {{breadth.five}}" + what + ", against {{breadth.fiveChance}} by chance."], pic: "five", odd: span(Math.max(p, q), LINES.chance - 0.1, 0.15), head: p >= LINES.chance ? "five names made {{breadth.five}}" + what : "{{breadth.lead}} made {{breadth.leadShare}}" + what };
  },
  funds: (g) => {
    const r = fundMoved(g, LINES.fundSaid, ["spy", "qqq", "iwm"]);
    return r ? { say: fundSaid(r).split(/(?<=\.) /), pic: "funds", odd: span(Math.abs(r.p - 0.5), 0.25, 0.25), head: fundSaid(r).split(" the four weeks to")[0] + " four weeks" } : null;
  },
  tide: (g, { told = false } = {}) => {
    const net = g.v("tide.net"), year = g.v("tide.year"), since = g.said("tide.since");
    if (net === null) return null;
    if (told) return g.settled && year !== null ? { say: ["Net option premium closed at the {{tide.year}} of its year."], pic: "tide", odd: 0 } : null;
    if (!g.settled) return { say: ["Net option premium stands at {{tide.net}} so far."], pic: "tide", odd: 0.3 };
    return { say: ["Net option premium closed at {{tide.net}}" + (since ? ", {{tide.since}}." : year === null ? "." : ", the {{tide.year}} of its year.")], pic: "tide", odd: Math.max(year === null ? 0.2 : Math.abs(year - 0.5) * 1.6, since ? 0.8 : 0), head: year === null ? null : "net option premium closed at {{tide.net}}, the {{tide.year}} of its year" };
  },
  path: (g, { proof = false, told = false } = {}) => {
    const net = g.v("tide.net"), run = g.v("tide.run"), at = g.v("tide.range"), times = g.v("tide.runTimes"), far = at === null ? null : g.v(at <= 0.5 ? "tide.high" : "tide.low");
    if (!g.settled || net === null || run === null || far === null || times === null || times < LINES.ranFar || (!proof && Math.abs(far) < LINES.started * Math.abs(net)) || (at > LINES.sessionEdge && at < 1 - LINES.sessionEdge)) return null;
    const from = run < 0 ? "high" : "low", verb = run < 0 ? "fell" : "climbed";
    return { say: [told ? "Net option premium stood at {{tide." + from + "}} at {{tide." + from + "At}}, then " + verb + " into the close." : "Net option premium " + verb + " from {{tide." + from + "}} at {{tide." + from + "At}} to {{tide.net}} at the close."], pic: "path", odd: 0.4 + 0.4 * span(times, LINES.ranFar, 2), head: "net option premium " + verb + " from {{tide." + from + "}} at {{tide." + from + "At}} to {{tide.net}}" };
  },
  iv: (g) => {
    const iv = g.v("vol.median"), up = g.v("vol.up"), down = g.v("vol.down"), usual = g.v("vol.usual"), extra = g.place("vol.extra"), day = g.v("index.day");
    if (iv === null || up === null || down === null) return null;
    if (Math.abs(iv) < LINES.iv) return { say: ["The median change in implied volatility was {{vol.median}}, close to none."], pic: "iv", odd: 0 };
    const share = iv > 0 ? "{{vol.up}} " : "{{vol.down}} ", lead = "implied volatility " + moved(iv) + " at " + share + ofWhom(g), known = usual !== null && day !== null && Math.abs(day) >= LINES.little;
    return { say: g.live ? [cap(lead) + ".", "The median change was {{vol.median}}" + (known ? ", against a usual {{vol.usual}}." : ".")] : [cap(lead) + ", a median change of {{vol.median}}.", known ? "Such a " + way(day, "rise", "fall") + " usually brings {{vol.usual}}." : null], pic: "iv", odd: extra === null ? span(Math.abs(iv), 0.2, 2.5) : span(Math.abs(extra - 0.5), 0.2, 0.3), head: lead };
  },
  term: (g) => {
    const slope = g.v("vol.slope"), gap = g.v("vol.premium");
    if (slope !== null && slope < 0) return { say: ["SPY's near expiries price more movement than its far ones."], cites: ["vol.slope"], pic: "term", odd: 0.7 };
    if (gap === null || gap > -LINES.realised || !g.has("vol.spy", "vol.past")) return null;
    return { say: ["SPY's options price {{vol.spy}} volatility after a month that realised {{vol.past}}."], pic: "term", odd: span(-gap, LINES.realised, 20), head: "SPY's options price {{vol.spy}} volatility after a month that realised {{vol.past}}" };
  },
  sectors: (g) => {
    const hi = g.v("sectors.bestDay"), lo = g.v("sectors.worstDay"), p = g.place("sectors.spread"), wide = g.v("sectors.wider"), times = g.v("index.times");
    if (hi === null || lo === null) return null;
    return { say: ["{{sectors.best}} led at {{sectors.bestDay}}, and {{sectors.worst}} trailed at {{sectors.worstDay}}.", wide === null || wide < LINES.odd ? null : wide >= LINES.top ? "That is the widest gap in a year." : "That gap is wider than on {{sectors.wider}} of days."], cites: wide !== null && wide >= LINES.top ? ["sectors.wider"] : [], pic: "sectors", odd: p === null ? 0.2 : span(p, 0.5, 0.5), head: "sectors parted by {{sectors.spread}}" + (times !== null && times < LINES.still ? " while " + the + " barely moved" : "") };
  },
  turn: (g) => {
    const day = g.v("sectors.turnDay"), same = g.v("sectors.turnSame");
    if (day === null || g.v("sectors.turnNet") === null || g.v("sectors.turnLean") === null) return null;
    return { say: ["{{sectors.turn}} stocks " + moved(day) + " {{sectors.turnDay}}, and the sector's net premium " + g.at + " {{sectors.turnNet}}.", same === null ? null : "The two share a sign on {{sectors.turnSame}} of days."], pic: "sectors", odd: 0.5 };
  },
  gamma: (g) => {
    const now = g.v("dealers.spyGamma"), gap = g.v("dealers.spyGap"), kept = now !== null && gammaKept(g, Math.sign(now)), near = gap !== null && Math.abs(gap) < LINES.gap, first = "Each percent SPY moves brings {{dealers.spyGamma}} of hedging " + way(now, "against", "with") + " it";
    if (now === null || g.live) return null;
    return { say: [first + ".", kept ? "At the previous close it was {{dealers.spyBefore}}." : gap === null ? null : "SPY closed {{dealers.spyGap}} " + way(gap, "above", "below") + " the price where that changes."], pic: "gamma", odd: now < 0 && kept ? 0.55 : near ? 0.5 : 0.25, head: near && !(now < 0 && kept) ? "SPY closed {{dealers.spyGap}} " + way(gap, "above", "below") + " the price where its dealer gamma changes sign" : first[0].toLowerCase() + first.slice(1) };
  },
  rates: (g) => {
    const seen = Object.keys(RATES).map((k) => ({ k, day: g.v("rates." + k), times: g.v("rates." + k + "Times") })).filter((r) => r.day !== null && r.day !== 0 && r.times !== null), far = [...seen].sort((a, b) => b.times - a.times)[0];
    if (!far) return null;
    const clause = (r) => RATES[r.k][0] + " " + moved(r.day) + " {{rates." + r.k + "}}", loud = far.times >= LINES.usual, rest = ["note", "gold", "crude", "euro"].map((k) => seen.find((r) => r.k === k)).filter((r) => r && (!loud || r.k !== far.k)).slice(0, 2);
    const both = rest.length ? cap(rest.map(clause).join(" and ")) + "." : null;
    return loud ? { say: ["Outside stocks, " + clause(far) + ", {{rates." + far.k + "Times}} " + RATES[far.k][1] + " usual day.", both], pic: "rates", odd: span(far.times, LINES.usual, 2), head: clause(far) + ", {{rates." + far.k + "Times}} " + RATES[far.k][1] + " usual day" }
      : both ? { say: ["Outside stocks, " + both[0].toLowerCase() + both.slice(1), "None of six markets passed its usual day."], pic: "rates", odd: 0 } : null;
  },
  flagged: (g) => {
    const five = g.v("flagged.five"), p = g.place("flagged.five");
    return five === null || p === null ? null : { say: ["Five names took {{flagged.five}} of the flagged premium."], pic: "flagged", odd: Math.abs(p - 0.5) * 1.4, head: "five names took {{flagged.five}} of the flagged premium" };
  },
  groups: (g) => {
    const day = g.v("groups.leadDay"), times = g.v("groups.leadTimes");
    if (day === null || times === null || times < LINES.group || day === 0) return null;
    return { say: ["The group of {{groups.lead}} " + moved(day) + " {{groups.leadDay}}, furthest from the market."], pic: "groups", odd: span(times, 0.8, 1.6), head: "the group of {{groups.lead}} " + moved(day) + " {{groups.leadDay}}" };
  },
  boards: (g) => {
    const p = g.place("boards.turned");
    return g.v("boards.turned") === null || p === null || (p < 0.9 && p > 0.1) ? null : { say: ["{{boards.turned}} of scored names changed side overnight, " + (p >= 0.9 ? "more" : "fewer") + " than on nine days in ten."], pic: "boards", odd: 0.3, head: "{{boards.turned}} of scored names changed side overnight" };
  },
  calendar: (g) => (g.said("calendar.release") && g.said("calendar.releaseAt") ? { say: ["{{calendar.release}} is due {{calendar.releaseAt}}."], pic: "calendar", odd: 0 } : null),
});

export const PROOF = Object.freeze({
  "broad-rise": "breadth", "broad-fall": "breadth", "narrow-rise": "breadth", "narrow-fall": "breadth", "half-rise": "breadth", "half-fall": "breadth", "plain-rise": "breadth", "plain-fall": "breadth",
  "rise-unpaid": "tide", "fall-bought": "tide", "premium-alone": "tide", "premium-with": "tide", "premium-ran": "path",
  "vol-with-rise": "iv", "calm-fall": "iv", "vol-alone": "iv", relief: "iv", stress: "iv", pinned: "gamma", "short-gamma": "gamma", rotation: "sectors", "one-name": "five", "sector-against": "turn", quiet: "index", "event-ahead": "calendar",
});
const SPARE = Object.freeze(["index", "breadth", "five", "funds", "tide", "path", "iv", "term", "sectors", "gamma", "rates", "flagged", "groups", "boards"]);

export function watchList(g) {
  const out = [], wait = g.v("calendar.releaseIn"), gap = g.any("dealers.spyGap"), flip = g.any("dealers.spyFlip"), roll = g.any("dealers.roll");
  const release = g.said("calendar.release") && g.said("calendar.releaseAt") ? { raw: "{{calendar.release}} is due {{calendar.releaseAt}}.", w: wait !== null && wait <= 2 ? 1 : 0.7 } : null;
  const report = g.said("calendar.report") && g.said("calendar.reportAt") && g.v("calendar.reportMove") !== null ? { raw: "{{calendar.report}} reports {{calendar.reportAt}}, with {{calendar.reportMove}} priced.", w: 0.6 } : null;
  const near = gap && flip && gap.grade >= 2 && flip.grade >= 2 && Math.abs(gap.v) <= 2.5 ? { raw: "SPY stands {{dealers.spyGap}} " + way(gap.v, "above", "below") + " {{dealers.spyFlip}}, where its dealer gamma changes sign.", w: Math.abs(gap.v) <= 1 ? 0.9 : 0.55 } : null;
  const expiry = roll && roll.grade >= 2 && roll.v >= 0.1 && g.any("dealers.expiry") ? { raw: "{{dealers.roll}} of SPY's gamma expires {{dealers.expiry}}.", w: 0.5 } : null;
  for (const x of [release, report, near, expiry]) if (x) out.push(x);
  return out.sort((a, b) => b.w - a.w).slice(0, MARKET_READING.watch);
}

const NO_STORY = Object.freeze({ mid: "No single story yet", close: "No single story", night: "No single story" });
const SMALL_DAY = The + " made a small move, and nothing else stood out.";
export const NO_TENSION = "Nothing else measured here disagrees with that.";

const joined = (xs) => (xs.length < 2 ? xs.join("") : xs.slice(0, -1).join(", ") + " and " + xs[xs.length - 1]);
export const SHORT = Object.freeze({ index: "the index", breadth: "breadth", funds: "fund money", tide: "option premium", vol: "implied volatility", dealers: "dealer gamma", sectors: "the sectors", flagged: "the flagged windows", groups: "the groups", boards: "the boards", rates: "rates and currencies", calendar: "the calendar" });

export function unknownOf(dossier) {
  const gone = marketUnknown(dossier), packets = obj(dossier.packets), kin = new Map(), out = [];
  for (const u of gone) {
    const old = / are from (?<day>.+)$/.exec(u.reason), key = /did not arrive|gave no/.test(u.reason) ? "" : old ? old.groups.day : null;
    if (key === null) out.push({ kinds: [u.kind], text: u.title + ": " + u.reason + "." }); else kin.set(key, [...(kin.get(key) || []), u.kind]);
  }
  const lines = [...kin].map(([day, kinds]) => ({ kinds, text: cap(joined(kinds.map((k) => SHORT[k]))) + (day ? (kinds.length > 1 || /s$/.test(SHORT[kinds[0]]) ? " stop at " : " stops at ") + day + "." : " did not arrive for this session.") })).concat(out);
  const late = obj(packets.rates).status !== "withheld" ? list(obj(packets.rates).late) : [];
  if (late.length) lines.push({ kinds: ["rates"], text: cap(lateSaid(late)) + "." });
  const dealers = obj(packets.dealers), clash = list(dealers.withheld).filter((w) => /Gamma$/.test(w.k));
  if (dealers.status === "partial" && clash.length) lines.push({ kinds: ["dealers"], text: clash.every((w) => /disagree/.test(w.reason)) ? "Dealer gamma in " + joined(clash.map((w) => w.reason.split(":")[0])) + ": two ways of counting the book disagree." : "Dealer gamma in " + clash[0].reason + "." });
  if (lines.length <= MARKET_READING.unknown) return lines;
  const kept = lines.slice(0, MARKET_READING.unknown - 1), told = new Set(kept.flatMap((x) => x.kinds)), rest = [...new Set(lines.slice(MARKET_READING.unknown - 1).flatMap((x) => x.kinds))].filter((k) => !told.has(k));
  return rest.length ? [...kept, { kinds: rest, text: "Also " + joined(rest.map((k) => SHORT[k])) + "." }] : kept;
}

function olderOf(dossier, facts) {
  const by = new Map();
  for (const [id, f] of Object.entries(facts)) {
    const k = id.split(".")[0];
    if (f.session && f.session < dossier.session) by.set(f.session, new Set(by.get(f.session)).add(k));
  }
  const days = [...by].sort((a, b) => (a[0] < b[0] ? 1 : -1)), named = (own) => MARKET_KINDS.filter((k) => own.has(k));
  if (!days.length) return null;
  return { session: days[0][0], kinds: named(new Set(days.flatMap(([, own]) => [...own]))), said: days.map(([d, own], i) => named(own).map((k) => MARKET_TITLES[k].toLowerCase()).join(", ") + " from " + weekdaySaid(d) + (i ? "" : "'s close")).join(" and ") };
}

export function itemOf(say, dossier, index, { cites = [], pic = null, shown = null } = {}) {
  let text = "", cut = null;
  const marks = [], raws = list(say).filter(Boolean);
  for (const raw of raws) {
    const f = fillRaw(raw, index, shown), at = text ? text.length + 1 : 0;
    if (!f.ok) return { item: null, why: f.why, detail: f.detail };
    if (text && cut === null) cut = text.length;
    marks.push(...f.marks.map(([a, b, id]) => [a + at, b + at, id]));
    text += (text ? " " : "") + f.text;
  }
  const ids = [...new Set([...raws.flatMap(slotsOf), ...cites.filter((id) => index.has(id))])];
  return { item: { text, marks, ...(cut === null ? {} : { cut }), cites: ids, pic: chooseArt(ids, dossier.art, pic) } };
}

const WITH = Object.freeze([
  [/^index\.(?:times|since)$/, ["index.day"]], [/^index\.spyTimes$/, ["index.spyDay"]], [/^index\.smallTimes$/, ["index.smallDay"]], [/^index\.size/, ["index.spyDay", "index.smallDay"]],
  [/^breadth\.gap$/, ["breadth.equal", "breadth.cap"]], [/^breadth\.lead/, ["breadth.lead"]],
  [/^funds\.spy/, ["funds.spySum", "funds.spyPlace"]], [/^funds\.qqq/, ["funds.qqqSum", "funds.qqqPlace"]], [/^funds\.iwm/, ["funds.iwmSum", "funds.iwmPlace"]],
  [/^tide\.lowAt$/, ["tide.low"]], [/^tide\.highAt$/, ["tide.high"]], [/^tide\.(?:range|run|runTimes)$/, ["tide.low", "tide.high"]], [/^tide\./, ["tide.net"]],
  [/^vol\.premium$/, ["vol.past"]], [/^vol\.(?:year|slope|premium)$/, ["vol.spy"]], [/^vol\.corr/, ["vol.corr", "vol.corrPast"]],
  [/^sectors\.turn/, ["sectors.turn", "sectors.turnDay", "sectors.turnNet"]], [/^flagged\.lead/, ["flagged.lead"]],
  [/^groups\.lead/, ["groups.lead", "groups.leadDay"]], [/^groups\.far/, ["groups.far", "groups.farDay", "groups.farGroup"]],
  [/^calendar\.release/, ["calendar.release"]], [/^calendar\.report/, ["calendar.report"]], [/^boards\.bull/, ["boards.bull"]], [/^boards\.bear/, ["boards.bear"]], [/^boards\.climb/, ["boards.climb"]],
]);
export const companions = (id) => WITH.flatMap(([re, ids]) => (re.test(id) ? ids : [])).filter((x) => x !== id);

export function finishReading(dossier, parts, extra = {}) {
  const index = marketIndex(dossier), items = [parts.thesis, ...parts.points, parts.tension, ...parts.watch].filter(Boolean), facts = {}, art = {};
  for (const id of new Set(items.flatMap((x) => list(x.cites).flatMap((c) => [c, ...companions(c)])))) {
    const f = index.get(id);
    if (f) facts[id] = { label: f.label, display: f.display, v: f.v, note: f.note, grade: f.grade, ...(f.here ? {} : { session: f.session }) };
  }
  for (const x of items) for (const p of [x.pic, ...list(x.cites).map(pictureOf)]) { const key = p ? ART_OF[p] : null; if (key && dossier.art[key]) art[key] = dossier.art[key]; }
  if (facts["sectors.wider"] && dossier.art.gap) art.gap = dossier.art.gap;
  return {
    v: MARKET_READING.v, session: dossier.session, slot: dossier.slot, label: dossier.label, generatedAt: dossier.generatedAt, print: dossier.print,
    ...(dossier.night ? { night: dossier.night } : {}), ...parts, unknown: unknownOf(dossier), older: olderOf(dossier, facts), note: items.some((x) => list(x.cites).some((id) => GAMMA_FACTS.includes(id))) ? MARKET_DEALER_NOTE : null,
    facts, art, ...extra,
  };
}

const sayOf = (x) => (Array.isArray(x.say) ? x.say : [x.raw]).filter(Boolean), idsOf = (x) => [...new Set([...sayOf(x).flatMap(slotsOf), ...list(x.cites)])];

function stoodOut(g, spare) {
  const year = g.v("tide.year");
  return spare.some((s) => s.odd >= MARKET_READING.stands || s.kind === "funds" || s.kind === "boards") || Math.max(g.v("breadth.up") ?? 0, g.v("breadth.down") ?? 0) >= LINES.broad || Math.abs(g.v("vol.median") ?? 0) >= LINES.ivLarge || (year !== null && (year <= LINES.side25 || year >= LINES.side75));
}

function headline(g, spare) {
  const best = spare.filter((s) => s.head).sort((a, b) => b.odd - a.odd)[0];
  if (!best || (smallDay(g) && !stoodOut(g, spare))) return { raw: SMALL_DAY, cites: [], theme: null };
  return { raw: (NO_STORY[g.slot] || NO_STORY.night) + ": " + best.head + ".", cites: [], theme: null };
}

const COUNTED = "breadth.n", TWINNED = /^(?:tide\.(?:net|low|high)|sectors\.(?:best|worst|turn)Day)$/;

export function codeParts(dossier, themes = null) {
  const g = marketReader(dossier), held = themes || heldThemes(dossier, g), theme = held[0] || null, duet = duetOf(held, g), codes = theme ? [theme.code, ...(duet ? [duet.also.code] : [])] : [];
  const lines = Object.fromEntries(Object.entries(TELL).map(([k, tell]) => [k, tell(g)]));
  if (lines.index && lines.index.odd >= MARKET_READING.stands) lines.breadth = TELL.breadth(g, { alone: true });
  const spare = SPARE.filter((k) => lines[k]).map((kind) => ({ kind, ...lines[kind] }));
  const thesis = theme ? { raw: duet ? duet.raw : thesisOf(theme, g), cites: [...new Set([...theme.ids, ...(duet ? duet.also.ids : [])])], theme: theme.code, ...(duet ? { also: duet.also.code } : {}) } : headline(g, spare);
  const points = [], shown = new Set(), told = new Set(), namesOf = (id) => [id, ...(TWINNED.test(id) && g.any(id) ? [id.split(".")[0] + " " + g.any(id).display] : [])];
  const free = (x) => !idsOf(x).filter((id) => id !== COUNTED).flatMap(namesOf).some((name) => told.has(name)), use = (x) => { for (const name of idsOf(x).flatMap(namesOf)) told.add(name); return x; };
  if (!theme) use(thesis);
  const add = (x) => { if (!x || points.length >= MARKET_READING.points || !free(x) || shown.has(x.pic)) return; points.push(use(x)); shown.add(x.pic); };
  const proofOf = (code) => lines[PROOF[code]] || TELL[PROOF[code]](g, { proof: true });
  for (const code of duet ? duet.order : codes) add(proofOf(code));
  const passing = theme ? heldTensions(dossier, codes, g) : [], open = passing.filter((t) => !t.said).map((t) => ({ raw: t.raw, cites: t.ids, code: t.code })).filter(free), against = open.find((t) => !shown.has(pictureOf(t.cites[0]))) || open[0] || null, quiet = Boolean(theme) && !passing.some((t) => !t.context);
  if (against) { use(against); for (const id of idsOf(against)) shown.add(pictureOf(id)); }
  if (!points.some((x) => idsOf(x).includes("index.day"))) add(lines.index);
  for (const t of held.slice(1)) add(proofOf(t.code));
  const loud = (s) => (s.odd >= MARKET_READING.odd ? 1 : 0);
  for (const s of spare.sort((a, b) => loud(b) - loud(a) || (loud(a) ? b.odd - a.odd : 0) || SPARE.indexOf(a.kind) - SPARE.indexOf(b.kind))) add(s);
  for (const again of [TELL.breadth(g, { alone: true }), TELL.path(g, { told: true }), TELL.tide(g, { told: true })]) add(again);
  const watch = watchList(g).filter(free).map((w) => ({ raw: w.raw, cites: [] }));
  let named = thesis.raw.includes(LIVE_NAMES);
  const brief = (raw) => { if (!raw || !raw.includes(LIVE_NAMES)) return raw; const out = named ? raw.replace(LIVE_NAMES, "of those names") : raw; named = true; return out; };
  return { held, thesis, points: points.map((x) => ({ say: x.say.map(brief), cites: x.cites || [], pic: x.pic })), tension: against ? { raw: brief(against.raw), cites: against.cites, code: against.code } : null, quiet, watch };
}

export function oftenSaid(dossier, codes) {
  const o = codes.length && dossier.slot !== "mid" ? oftenOf(pastOn(dossier), codes) : null;
  if (!o) return null;
  const many = codes.length > 1, closes = " of the past " + o.n + " closes";
  return { ...o, text: o.k ? (many ? "Both held at " : "This held at ") + o.k + closes + ", last on " + daySaid(o.last) + "." : (many ? "The two have not held together at any" : "This has not held at any") + closes + "." };
}

export function marketFallback(dossier, themes = null) {
  if (!marketReady(dossier)) return null;
  const parts = codeParts(dossier, themes), index = marketIndex(dossier);
  const make = ({ raw, say, cites, pic = null, ...rest }) => { const r = itemOf(say || [raw], dossier, index, { cites, pic }); if (!r.item) throw new Error("the site's own sentence does not fill: " + r.why + " " + r.detail + " in " + (say || [raw]).join(" ")); return { ...r.item, ...rest }; };
  const tension = parts.tension ? make(parts.tension) : parts.quiet ? { text: NO_TENSION, marks: [], cites: [], pic: null, none: true } : null, often = oftenSaid(dossier, [parts.thesis.theme, parts.thesis.also].filter(Boolean));
  return finishReading(dossier, { thesis: make(parts.thesis), points: parts.points.map(make), tension, watch: parts.watch.map(make), ...(often ? { often } : {}) }, { by: "code", held: parts.held.map((t) => t.code) });
}

export const readingText = (r) => [r.thesis, ...r.points, r.tension, ...r.watch].filter(Boolean).map((x) => x.text);

export function storedMarket(value) {
  const r = obj(value);
  if (r.v !== MARKET_READING.v || typeof r.session !== "string" || typeof obj(r.thesis).text !== "string" || !Array.isArray(r.points) || !Array.isArray(r.watch)) return null;
  return r;
}

export { heldThemes, themeOf };
