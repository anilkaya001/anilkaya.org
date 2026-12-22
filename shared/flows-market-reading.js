import { agreeSign, dropEcho, echoesBefore } from "./flows-reading-brief.js";
import { weekdaySaid } from "./flows-day-story.js";
import { GAMMA_FACTS, MARKET_DEALER_NOTE, MARKET_KINDS, MARKET_TITLES, marketIndex, marketReady, marketUnknown } from "./flows-market-dossier.js";
import { LINES, duetOf, fundMoved, fundSaid, heldTensions, heldThemes, marketReader, sidesAgree, smallDay, themeOf, thesisOf } from "./flows-market-themes.js";

export const MARKET_READING = Object.freeze({
  v: 1, thesisWords: 18, sentenceWords: 14, points: 3, watch: 2, unknown: 4, odd: 0.2, stands: 0.5,
  capBytes: 12288,
});

const SLOT = /\{\{\s*([A-Za-z][A-Za-z0-9_.]*)\s*\}\}/;
const obj = (v) => (v !== null && typeof v === "object" && !Array.isArray(v) ? v : {});
const list = (v) => (Array.isArray(v) ? v : []);
const finite = (v) => typeof v === "number" && Number.isFinite(v);
const clamp = (v) => Math.max(0, Math.min(1, v));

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
    const signed = signedFor(f.display, out, after, id, f.v);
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
  [/^breadth\.(?:five|fiveCap|lead|leadShare|leadDay)$/, "five"], [/^breadth\./, "breadth"],
  [/^funds\./, "funds"], [/^tide\.(?:low|lowAt|high|highAt|range|run|runTimes)$/, "path"], [/^tide\./, "tide"],
  [/^vol\.(?:median|up|down)$/, "iv"], [/^vol\.corr/, "corr"], [/^vol\./, "term"],
  [/^dealers\.(?:expiry|roll)$/, "roll"], [/^dealers\.qqq/, "gammaq"], [/^dealers\./, "gamma"],
  [/^sectors\./, "sectors"], [/^flagged\./, "flagged"], [/^groups\./, "groups"], [/^boards\./, "boards"], [/^rates\./, "rates"], [/^calendar\./, "calendar"],
]);

const ART_OF = Object.freeze({ index: "index", breadth: "breadth", five: "five", funds: "funds", path: "tide", tide: "tide", iv: "iv", term: "term", gamma: "gamma", gammaq: "gamma", sectors: "sectors", flagged: "flagged", groups: "groups", calendar: "calendar", corr: null, boards: null, rates: null, roll: null });

export const pictureOf = (id) => { const hit = PICTURES.find(([re]) => re.test(id)); return hit ? hit[1] : null; };
const SAME = Object.freeze({ path: "tide", gammaq: "gamma" });
const subjectOf = (id) => { const p = pictureOf(id); return SAME[p] || p; };

const ALSO = Object.freeze({ path: /^tide\.net$/, breadth: /^index\.day$/, sectors: /^index\.day$/ });
export const covers = (picture, id) => pictureOf(id) === picture || Boolean(ALSO[picture] && ALSO[picture].test(id));

export function chooseArt(cites, art, wanted = null) {
  const books = (p) => list(obj(art).gamma).some((r) => r.t === (p === "gamma" ? "SPY" : "QQQ"));
  const held = (p) => p === "corr" || (ART_OF[p] ? Boolean(obj(art)[ART_OF[p]]) && (p !== "path" || list(obj(art.tide).path).length > 1) && (!/^gamma/.test(p) || books(p)) : false);
  if (wanted && held(wanted)) return wanted;
  const seen = [...new Set(cites.map(pictureOf))].filter((p) => p && held(p)), votes = new Map(seen.map((p) => [p, cites.filter((id) => covers(p, id)).length]));
  const ranked = [...votes].sort((a, b) => b[1] - a[1] || Number(a[0] === "index") - Number(b[0] === "index"));
  return ranked.length ? ranked[0][0] : null;
}

const way = (v, up, down) => (v > 0 ? up : down);
const moved = (v) => way(v, "rose", "fell");

const averageSaid = (g) => {
  const equal = g.v("breadth.equal");
  return equal === null || Math.abs(equal) < LINES.speck ? "" : " The average " + g.one + " " + way(equal, "gained", "lost") + " {{breadth.equal}}.";
};
const withMost = (g, side) => [g.own + (side > 0 ? " rose {{index.day}}, and {{breadth.up}} of " + g.who + " rose with it." : " fell {{index.day}}, and {{breadth.down}} of " + g.who + " fell with it.") + averageSaid(g), "breadth"];

const PROOFS = Object.freeze({
  "broad-rise": (g) => withMost(g, 1), "broad-fall": (g) => withMost(g, -1), "plain-rise": (g) => withMost(g, 1), "plain-fall": (g) => withMost(g, -1),
  "narrow-rise": (g) => [g.own + " rose {{index.day}}, though only {{breadth.up}} of " + g.who + " rose." + fiveSaid(g, "gain"), notable(g) ? "five" : "breadth"],
  "narrow-fall": (g) => [g.own + " fell {{index.day}}, though {{breadth.up}} of " + g.who + " rose." + fiveSaid(g, "loss"), notable(g) ? "five" : "breadth"],
  "half-rise": (g) => [g.own + " rose {{index.day}}, and {{breadth.up}} of " + g.who + " rose with it." + carriedSaid(g, 1), notable(g) ? "five" : "breadth"],
  "half-fall": (g) => [g.own + " fell {{index.day}}, and {{breadth.down}} of " + g.who + " fell with it." + carriedSaid(g, -1), notable(g) ? "five" : "breadth"],
  "rise-unpaid": (g) => [g.own + " rose {{index.day}}, and net option premium " + g.at + " {{tide.net}}." + agreeSaid(g), "tide"],
  "fall-bought": (g) => [g.own + " fell {{index.day}}, and net option premium " + g.at + " {{tide.net}}." + agreeSaid(g), "tide"],
  "premium-alone": (g) => ["Net option premium closed at {{tide.net}}, the {{tide.year}} of its year. " + g.own + " moved {{index.times}} its usual day.", "tide"],
  "premium-with": (g) => ["Net option premium " + g.at + " {{tide.net}}, the {{tide.year}} of its year. " + g.own + " " + moved(g.v("index.day")) + " {{index.day}}.", "tide"],
  "premium-ran": (g) => (g.v("tide.run") < 0
    ? ["Net option premium fell from {{tide.high}} at {{tide.highAt}} to {{tide.net}} at the close. " + g.own + " " + moved(g.v("index.day")) + " {{index.day}}.", "path"]
    : ["Net option premium climbed from {{tide.low}} at {{tide.lowAt}} to {{tide.net}} at the close. " + g.own + " " + moved(g.v("index.day")) + " {{index.day}}.", "path"]),
  "vol-with-rise": (g) => [g.own + " rose {{index.day}}, and implied volatility rose at {{vol.up}} of " + g.who + ". The median change was {{vol.median}}.", "iv"],
  "calm-fall": (g) => [g.own + " fell {{index.day}}, and implied volatility fell at {{vol.down}} of " + g.who + ". The median change was {{vol.median}}.", "iv"],
  relief: (g) => [g.own + " rose {{index.day}}, and implied volatility fell at {{vol.down}} of " + g.who + ". The median change was {{vol.median}}.", "iv"],
  stress: (g) => [g.own + " fell {{index.day}}, and implied volatility rose at {{vol.up}} of " + g.who + ". The median change was {{vol.median}}.", "iv"],
  "vol-alone": (g) => ["Implied volatility rose at {{vol.up}} of " + g.who + ", a median change of {{vol.median}}. " + g.own + " moved {{index.times}} its usual day.", "iv"],
  pinned: () => ["Each percent SPY moves brings {{dealers.spyGamma}} of hedging against it. SPY closed {{dealers.spyGap}} above the price where that changes.", "gamma"],
  "short-gamma": (g) => ["SPY " + moved(g.v("index.spyDay")) + " {{index.spyDay}}, {{index.spyTimes}} its usual day. Each percent it moves brings {{dealers.spyGamma}} of hedging with it.", "gamma"],
  rotation: (g) => ["{{sectors.best}} led at {{sectors.bestDay}} and {{sectors.worst}} trailed at {{sectors.worstDay}}. " + (edgeTurned(g) || g.own + " " + (g.v("index.day") === 0 ? "ended where it began." : moved(g.v("index.day")) + " {{index.day}}.")), "sectors"],
  "one-name": (g) => ["{{breadth.lead}} " + moved(g.v("breadth.leadDay")) + " {{breadth.leadDay}} and made {{breadth.leadShare}} of the gross " + way(g.v("breadth.leadDay"), "gain", "loss") + ". " + g.own + " " + moved(g.v("index.day")) + " {{index.day}}.", "five"],
  "sector-against": (g) => [g.own + " " + moved(g.v("index.day")) + " {{index.day}} and {{sectors.turn}} stocks " + moved(g.v("sectors.turnDay")) + " {{sectors.turnDay}}. Their net option premium " + g.at + " {{sectors.turnNet}}, {{sectors.turnShare}} of all sectors' net.", "sectors"],
  quiet: (g) => [g.own + " moved {{index.times}} its usual day, and {{breadth.up}} of " + g.who + " rose. Net option premium closed at the {{tide.year}} of its year.", "index"],
  "event-ahead": (g) => [g.own + " moved {{index.times}} its usual day. {{calendar.release}} is due {{calendar.releaseAt}}.", "calendar"],
});

function notable(g) {
  const five = g.v("breadth.five"), cap = g.any("breadth.fiveCap");
  return five !== null && cap !== null && cap.v > 0 && five >= LINES.fiveTimes * cap.v && sidesAgree(g);
}

function edgeTurned(g) {
  const t = g.said("sectors.turn"), share = g.v("sectors.turnShare"), edge = t === null ? null : t === g.said("sectors.best") ? "leader" : t === g.said("sectors.worst") ? "laggard" : null;
  return edge && share !== null && share >= LINES.turnSmall && g.v("sectors.turnNet") !== null ? "The " + edge + "'s net option premium " + g.at + " {{sectors.turnNet}}, {{sectors.turnShare}} of all sectors' net." : "";
}

function fiveSaid(g, side) {
  return notable(g) ? " Five names made {{breadth.five}} of the gross " + side + " on {{breadth.fiveCap}} of the value." : "";
}

function aloneSaid(g, lead) {
  const share = g.v("breadth.leadShare"), f = g.any("breadth.leadShare");
  return Boolean(lead) && share !== null && f.ref > 0 && share >= 0.15 && share >= LINES.nameTimes * f.ref;
}

function carriedSaid(g, side) {
  const lead = g.v("breadth.leadDay"), what = way(side, "gain", "loss");
  if (notable(g)) return fiveSaid(g, what);
  if (sidesAgree(g) && aloneSaid(g, lead)) return " {{breadth.lead}} alone made {{breadth.leadShare}} of the gross " + what + ".";
  return averageSaid(g);
}

function agreeSaid(g) {
  const share = g.v("tide.agree");
  return share !== null && share >= 0.6 ? " They share a sign on {{tide.agree}} of days." : " That is the {{tide.year}} of its year.";
}

const span = (v, line, wide) => clamp((v - line) / wide), NONE = Object.freeze(new Set());
const MONTH = "SPY's options price {{vol.spy}} volatility after a month that realised {{vol.past}}.";

const OTHERS = Object.freeze({
  index: (g) => {
    const day = g.v("index.day"), times = g.v("index.times"), spy = g.v("index.spyDay"), wide = g.v("index.spyTimes"), since = g.said("index.since"), apart = g.v("index.sizeTimes"), gap = g.v("index.sizeGap");
    if (day === null || day === 0) return null;
    const small = apart !== null && apart >= LINES.size ? " Small companies " + g.end + " {{index.sizeGap}} " + way(gap, "ahead of", "behind") + " large ones." : "";
    if (spy !== null && spy * day < 0 && Math.min(Math.abs(spy), Math.abs(day)) >= LINES.speck && wide !== null && Math.max(times ?? 0, wide) >= LINES.still) return { raw: g.own + " " + moved(day) + " {{index.day}} while SPY " + moved(spy) + " {{index.spyDay}}." + small, odd: 0.35 + 0.3 * span(wide, 0, 2) };
    const first = since ? g.own + " " + moved(day) + " {{index.day}}, {{index.since}}." : times === null ? null : g.own + " " + moved(day) + " {{index.day}}, {{index.times}} its usual day.";
    return first ? { raw: first + small, odd: Math.max(since ? 0.7 : 0, span(times ?? 0, LINES.usual, 2), apart === null ? 0 : span(apart, LINES.size, 2)) } : null;
  },
  breadth: (g, apart = NONE) => {
    const up = g.v("breadth.up"), down = g.v("breadth.down"), lead = g.v("breadth.leadDay"), equal = g.v("breadth.equal");
    if (up === null || down === null) return null;
    const most = up >= down, off = Math.abs(up - 0.5), alone = !apart.has("five") && aloneSaid(g, lead);
    const known = !alone && equal !== null, hardly = known && Math.abs(equal) < LINES.speck;
    const rest = alone ? ", and {{breadth.lead}} alone made {{breadth.leadShare}} of the gross " + way(lead, "gain", "loss") + "." : hardly ? ", and the average " + g.one + " hardly moved." : known ? (equal > 0 === most ? ", and" : ", though") + " the average " + g.one + " " + way(equal, "gained", "lost") + " {{breadth.equal}}." : off <= 0.04 ? ", close to even." : ".";
    return { cites: hardly ? ["breadth.equal"] : [], raw: (most ? "{{breadth.up}} of " + g.who + " rose" : "{{breadth.down}} of " + g.who + " fell") + rest, odd: Math.max(span(off, 0.05, 0.35), alone ? 0.6 : 0) };
  },
  funds: (g) => {
    const r = fundMoved(g, LINES.fundSaid, ["spy", "qqq", "iwm"]);
    return r ? { raw: fundSaid(r), odd: span(Math.abs(r.z), LINES.fundSaid, 4) } : null;
  },
  tide: (g) => {
    const net = g.v("tide.net"), year = g.v("tide.year"), since = g.said("tide.since"), at = g.v("tide.range"), times = g.v("tide.runTimes");
    if (net === null) return null;
    if (!g.settled) return { raw: "Net option premium stands at {{tide.net}} so far.", odd: 0.3 };
    const first = since ? "Net option premium closed at {{tide.net}}, {{tide.since}}." : year === null ? "Net option premium closed at {{tide.net}}." : "Net option premium closed at {{tide.net}}, the {{tide.year}} of its year.";
    const far = at === null ? null : g.v(at <= 0.5 ? "tide.high" : "tide.low");
    const ran = far !== null && Math.abs(far) >= LINES.started * Math.abs(net) && times !== null && times >= LINES.ranFar ? (at <= LINES.sessionEdge ? " It had stood at {{tide.high}} at {{tide.highAt}}." : at >= 1 - LINES.sessionEdge ? " It had stood at {{tide.low}} at {{tide.lowAt}}." : "") : "";
    return { raw: first + ran, odd: Math.max(year === null ? 0.2 : Math.abs(year - 0.5) * 1.6, ran ? 0.55 : 0, since ? 0.8 : 0) };
  },
  vol: (g, apart = NONE) => {
    const iv = g.v("vol.median"), up = g.v("vol.up"), down = g.v("vol.down"), slope = g.v("vol.slope"), gap = g.v("vol.premium");
    const curve = slope !== null && slope < 0, month = !curve && !apart.has("term") && gap !== null && gap <= -LINES.realised && g.has("vol.spy", "vol.past");
    const more = curve ? "SPY's near expiries price more movement than its far ones." : month ? MONTH : "", known = iv !== null && up !== null && down !== null, large = known && Math.abs(iv) >= LINES.iv;
    const own = large ? "Implied volatility " + moved(iv) + " at " + (iv > 0 ? "{{vol.up}}" : "{{vol.down}}") + " of " + g.who + ", a median change of {{vol.median}}." : known && !more ? "The median change in implied volatility was {{vol.median}}, close to none." : "";
    if (!own && !more) return null;
    return { raw: [own, more].filter(Boolean).join(" "), cites: curve ? ["vol.slope"] : month ? ["vol.premium"] : [], odd: Math.max(large ? span(Math.abs(iv), 0.2, 2.5) : 0, curve ? 0.7 : 0, month ? span(-gap, LINES.realised, 20) : 0) };
  },
  sectors: (g) => {
    const hi = g.v("sectors.bestDay"), lo = g.v("sectors.worstDay"), gap = g.v("sectors.spread");
    if (hi === null || lo === null) return null;
    return { raw: "{{sectors.best}} led at {{sectors.bestDay}}, and {{sectors.worst}} trailed at {{sectors.worstDay}}.", odd: span(gap, 1, 4) };
  },
  dealers: (g) => {
    const gamma = g.v("dealers.spyGamma"), gap = g.v("dealers.spyGap");
    if (gamma === null) return null;
    return { raw: "Each percent SPY moves brings {{dealers.spyGamma}} of hedging " + way(gamma, "against", "with") + " it." + (gap !== null ? " SPY closed {{dealers.spyGap}} " + way(gap, "above", "below") + " the price where that changes." : ""), odd: gamma < 0 ? 0.62 : gap !== null && Math.abs(gap) < LINES.gap ? 0.55 : 0.3 };
  },
  flagged: (g) => {
    const five = g.v("flagged.five");
    return five === null ? null : { raw: "Five names took {{flagged.five}} of the flagged premium.", odd: placeOdd(g, "flagged.five") };
  },
  groups: (g) => {
    const day = g.v("groups.leadDay"), times = g.v("groups.leadTimes");
    if (day === null || times === null || times < LINES.group || day === 0) return null;
    return { raw: "The group of {{groups.lead}} " + moved(day) + " {{groups.leadDay}}, furthest from the market.", odd: span(times, 0.8, 1.6) };
  },
  boards: (g) => {
    const f = g.any("boards.turned"), p = obj(f && f.place).p;
    return g.v("boards.turned") === null || !finite(p) || (p < 0.95 && p > 0.05) ? null : { raw: "{{boards.turned}} of scored names changed side overnight, " + (p >= 0.9 ? "more" : "fewer") + " than on nine days in ten.", odd: 0.3 };
  },
});

function placeOdd(g, id) {
  const p = obj(obj(g.any(id)).place).p;
  return finite(p) ? Math.abs(p - 0.5) * 1.4 : 0;
}

export function watchList(g) {
  const out = [], wait = g.v("calendar.releaseIn"), gap = g.any("dealers.spyGap"), flip = g.any("dealers.spyFlip"), roll = g.any("dealers.roll");
  const release = g.said("calendar.release") && g.said("calendar.releaseAt") ? { raw: "{{calendar.release}} is due {{calendar.releaseAt}}.", w: wait !== null && wait <= 2 ? 1 : 0.7 } : null;
  const report = g.said("calendar.report") && g.said("calendar.reportAt") && g.v("calendar.reportMove") !== null ? { raw: "{{calendar.report}} reports {{calendar.reportAt}}, with {{calendar.reportMove}} priced.", w: 0.6 } : null;
  const near = gap && flip && gap.grade >= 2 && flip.grade >= 2 && Math.abs(gap.v) <= 2.5 ? { raw: "SPY stands {{dealers.spyGap}} " + way(gap.v, "above", "below") + " {{dealers.spyFlip}}, where its dealer gamma changes sign.", w: Math.abs(gap.v) <= 1 ? 0.9 : 0.55 } : null;
  const expiry = roll && roll.grade >= 2 && roll.v >= 0.1 && g.any("dealers.expiry") ? { raw: "{{dealers.roll}} of SPY's gamma expires {{dealers.expiry}}.", w: 0.5 } : null;
  for (const x of [release, report, near, expiry]) if (x) out.push(x);
  return out.sort((a, b) => b.w - a.w).slice(0, MARKET_READING.watch);
}

const NO_THEME = Object.freeze({ mid: "So far the pieces do not add up to a single story.", close: "The day's pieces do not add up to a single story.", night: "The day's pieces do not add up to a single story." });
const SMALL_DAY = "The index made a small move, and nothing else stood out.";
export const NO_TENSION = "Nothing else measured here disagrees with that.";

function unknownOf(dossier) {
  const out = marketUnknown(dossier).map((u) => ({ kind: u.kind, title: u.title, reason: u.reason }));
  const dealers = obj(obj(dossier.packets).dealers), clash = list(dealers.withheld).filter((w) => /Gamma$/.test(w.k));
  if (dealers.status === "partial" && clash.length) out.push({ kind: "dealers", title: MARKET_TITLES.dealers, reason: clash.length > 1 && clash.every((w) => /disagree/.test(w.reason)) ? "two ways of counting SPY's and QQQ's books disagree on the sign" : clash[0].reason });
  return out.slice(0, MARKET_READING.unknown);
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

function itemOf(raw, dossier, index, { cites = [], pic = null, shown = null } = {}) {
  const f = fillRaw(raw, index, shown);
  if (!f.ok) return { item: null, why: f.why, detail: f.detail };
  const ids = [...new Set([...slotsOf(raw), ...cites.filter((id) => index.has(id))])];
  return { item: { text: f.text, marks: f.marks, cites: ids, pic: chooseArt(ids, dossier.art, pic) } };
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
  return {
    v: MARKET_READING.v, session: dossier.session, slot: dossier.slot, label: dossier.label, generatedAt: dossier.generatedAt, print: dossier.print,
    ...parts, unknown: unknownOf(dossier), older: olderOf(dossier, facts), note: items.some((x) => list(x.cites).some((id) => GAMMA_FACTS.includes(id))) ? MARKET_DEALER_NOTE : null,
    facts, art, ...extra,
  };
}

const kindsOf = (skip, g, apart) => Object.entries(OTHERS).filter(([kind]) => !skip.has(kind)).map(([kind, say]) => { const s = say(g, apart); return s ? { kind, ...s } : null; }).filter(Boolean);
const idsOf = (x) => [...slotsOf(x.raw), ...list(x.cites)], subjectsOf = (x) => new Set(idsOf(x).map(subjectOf).filter((s) => s && s !== "index"));
const shares = (a, b) => [...a].some((x) => b.has(x));

function stoodOut(g) {
  const year = g.v("tide.year");
  return kindsOf(NONE, g, NONE).some((s) => s.odd >= MARKET_READING.stands || s.kind === "funds" || s.kind === "boards") || Math.max(g.v("breadth.up") ?? 0, g.v("breadth.down") ?? 0) >= LINES.broad
    || Math.abs(g.v("vol.median") ?? 0) >= LINES.ivLarge || (g.v("sectors.spread") ?? 0) >= LINES.spread || (year !== null && (year <= LINES.side25 || year >= LINES.side75));
}

const noTheme = (g) => (smallDay(g) && !stoodOut(g) ? SMALL_DAY.replace("The index", g.The) : NO_THEME[g.slot] || NO_THEME.night);

export function codeParts(dossier, themes = null) {
  const g = marketReader(dossier), held = themes || heldThemes(dossier, g), theme = held[0] || null, points = [], used = new Set();
  const free = (x) => !idsOf(x).some((id) => used.has(id)), use = (x) => { idsOf(x).forEach((id) => used.add(id)); return x; };
  const add = (x) => { if (x && points.length < MARKET_READING.points && free(x)) points.push(use(x)); };
  const duet = duetOf(held, g), thesis = theme ? { raw: duet ? duet.raw : thesisOf(theme, g), cites: [...new Set([...theme.ids, ...(duet ? duet.also.ids : [])])], theme: theme.code, ...(duet ? { also: duet.also.code } : {}) } : { raw: noTheme(g), cites: [], theme: null };
  const proofOf = (t) => { const [raw, pic] = PROOFS[t.code](g); return { raw, pic, cites: [] }; }, taken = () => new Set(points.flatMap((x) => slotsOf(x.raw)).filter((id) => !id.startsWith("index.")).map((id) => id.split(".")[0])), told = () => new Set(points.flatMap((x) => [...subjectsOf(x)]));
  const lineOf = (t, apart) => { const kind = t.kinds.find((k) => k !== "index"), own = proofOf(t), other = kind && OTHERS[kind] ? OTHERS[kind](g, apart) : null; return kind && taken().has(kind) ? null : free(own) && !shares(subjectsOf(own), told()) ? own : other ? { raw: other.raw, cites: other.cites || [] } : null; };
  if (theme) points.push(use(proofOf(theme)));
  let second = duet ? lineOf(duet.also, NONE) : null, against = null;
  for (const t of theme ? heldTensions(dossier, theme.code, g, duet ? duet.also.code : null) : []) {
    const said = { raw: t.raw, cites: t.ids, code: t.code }, about = subjectsOf(said), line = duet ? lineOf(duet.also, about) : null;
    if (!free(said) || (line && shares(about, subjectsOf(line)))) continue;
    against = said;
    second = line;
    break;
  }
  if (second) add(second);
  if (against) use(against);
  const apart = against ? subjectsOf(against) : NONE, near = (x) => shares(apart, subjectsOf(x));
  for (const t of held.slice(1)) { const line = lineOf(t, apart); if (line && !near(line)) add(line); }
  const said = points.some((x) => slotsOf(x.raw).includes("index.day")), loud = (s) => (s.odd >= MARKET_READING.odd ? 1 : 0), first = (s) => (!said && s.kind === "index" ? 1 : 0);
  const spare = kindsOf(taken(), g, apart).sort((a, b) => Number(near(a)) - Number(near(b)) || first(b) - first(a) || loud(b) - loud(a) || (loud(a) ? b.odd - a.odd : 0) || MARKET_KINDS.indexOf(a.kind) - MARKET_KINDS.indexOf(b.kind)).map((s) => ({ raw: s.raw, cites: s.cites || [] }));
  for (const s of spare) add(s);
  const watch = watchList(g).filter((w) => !slotsOf(w.raw).some((id) => used.has(id))).map((w) => ({ raw: w.raw, cites: [] }));
  return { held, thesis, points, tension: against, watch };
}

export function marketFallback(dossier, themes = null) {
  if (!marketReady(dossier)) return null;
  const parts = codeParts(dossier, themes), index = marketIndex(dossier);
  const make = ({ raw, cites, pic = null, ...rest }) => { const r = itemOf(raw, dossier, index, { cites, pic }); if (!r.item) throw new Error("the site's own sentence does not fill: " + r.why + " " + r.detail + " in " + raw); return { ...r.item, ...rest }; };
  const tension = parts.tension ? make(parts.tension) : parts.thesis.theme ? { text: NO_TENSION, marks: [], cites: [], pic: null, none: true } : null;
  return finishReading(dossier, { thesis: make(parts.thesis), points: parts.points.map(make), tension, watch: parts.watch.map(make) }, { by: "code", held: parts.held.map((t) => t.code) });
}

export const readingText = (r) => [r.thesis, ...r.points, r.tension, ...r.watch].filter(Boolean).map((x) => x.text);

export function storedMarket(value) {
  const r = obj(value);
  if (r.v !== MARKET_READING.v || typeof r.session !== "string" || typeof obj(r.thesis).text !== "string" || !Array.isArray(r.points) || !Array.isArray(r.watch)) return null;
  return r;
}

export { heldThemes, themeOf };
