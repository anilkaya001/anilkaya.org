import { MARKET, marketIndex } from "./flows-market-dossier.js";
import { DAY_STORY } from "./flows-day-story.js";
import { oftenOf, pastOn } from "./flows-market-often.js";

export const LINES = Object.freeze({
  still: 0.35, moved: 0.7, usual: 1, far: 1.25, full: 2, little: 0.0025, speck: 0.0005,
  broad: 0.65, most: 0.52, narrow: 0.48, even: 0.55, evenLow: 0.45, middle: 0.35,
  floor: DAY_STORY.tideWeight, high: 0.9, low: 0.1, lean: 0.35, alone: 0.85, aloneLow: 0.15, quietLow: 0.2, quietHigh: 0.8, side75: 0.75, side25: 0.25,
  iv: 0.3, ivMost: 0.6, ivLarge: 1, ivWide: 0.7,
  odd: 0.8, top: 0.995, chance: 0.9, side: 0.005, turnMove: 0.01, turnSmall: 0.005, held: MARKET.gammaHeld,
  gap: 0.5, group: 1.2, realised: 5, sessionEdge: 0.12, run: 1.2, ranFar: 0.6, started: 0.1,
  release: 1, fund: 0.9, fundSaid: 0.8, aside: 0.25, often: 0.2, duetWords: 18,
});

const list = (v) => (Array.isArray(v) ? v : []);
const finite = (v) => typeof v === "number" && Number.isFinite(v);
const wayOf = (v) => (v > 0 ? 1 : v < 0 ? -1 : 0);
const clamp = (v) => Math.max(0, Math.min(1, v));
const over = (v, line, span) => clamp((v - line) / span);
const mean = (...xs) => xs.reduce((a, x) => a + x, 0) / xs.length;
export const wordsOf = (text) => String(text).trim().split(/\s+/).filter(Boolean).length;

export const INDEX_SAID = "the Nasdaq 100";
export const LIVE_NAMES = "of the {{breadth.n}} names read live", ofWhom = (g) => (g.live ? LIVE_NAMES : "of stocks");
const The = "The Nasdaq 100", the = INDEX_SAID;

export function marketReader(dossier) {
  const index = marketIndex(dossier), live = dossier.slot === "mid" || dossier.slot === "close";
  const usable = (id, min) => { const f = index.get(id); return f && f.here && f.grade >= min ? f : null; };
  return {
    index, live, slot: dossier.slot, settled: dossier.slot !== "mid", who: live ? "names read live" : "stocks", one: live ? "name" : "stock", at: dossier.slot === "mid" ? "stands at" : "closed at",
    v: (id, min = 2) => { const f = usable(id, min); return f && typeof f.v === "number" ? f.v : null; },
    said: (id, min = 2) => { const f = usable(id, min); return f && typeof f.v === "string" ? f.v : null; },
    place: (id, min = 2) => { const f = usable(id, min); return f && f.place && finite(f.place.p) ? f.place.p : null; },
    has: (...ids) => ids.every((id) => usable(id, 2) !== null),
    any: (id) => index.get(id) || null,
  };
}

const and = (...xs) => xs.every((x) => x !== null && x !== undefined);

export function fundMoved(g, line, names = ["spy", "qqq"]) {
  const usable = (id) => { const f = g.any(id); return f && f.grade >= 2 && typeof f.v === "number" ? f.v : null; };
  return names.map((k) => ({ k, p: usable("funds." + k + "Place"), sum: usable("funds." + k + "Sum") })).filter((r) => and(r.p, r.sum) && r.sum !== 0 && (r.sum > 0 ? r.p >= line : 1 - r.p >= line)).sort((a, b) => Math.abs(b.p - 0.5) - Math.abs(a.p - 0.5))[0] || null;
}

export const fundSaid = (r) => r.k.toUpperCase() + (r.sum < 0 ? " lost {{funds." + r.k + "Sum}} to redemptions" : " added {{funds." + r.k + "Sum}} of new shares") + " in the four weeks to {{funds." + r.k + "To}}. That is the {{funds." + r.k + "Place}} of its year.";

export function sidesAgree(g) {
  const lead = g.v("breadth.leadDay"), day = g.v("index.day");
  return and(lead, day) && day !== 0 && wayOf(lead) === wayOf(day);
}

export function gammaKept(g, side) {
  const now = g.v("dealers.spyGamma"), before = g.v("dealers.spyBefore");
  return and(now, before) && wayOf(now) === side && wayOf(before) === side && Math.min(Math.abs(now), Math.abs(before)) >= LINES.held * Math.max(Math.abs(now), Math.abs(before));
}

function core(g) {
  const day = g.v("index.day"), times = g.v("index.times"), raw = g.v("tide.net"), size = g.v("tide.size"), up = g.v("breadth.up"), down = g.v("breadth.down"), wide = g.v("index.spyTimes"), real = day !== null && Math.abs(day) >= LINES.little;
  return {
    day, times, up, down, wide, paid: raw, net: raw !== null && (size === null || size >= LINES.floor) ? raw : null, year: g.v("tide.year"), agree: g.v("tide.agree"), iv: g.v("vol.median"), ivUp: g.v("vol.up"), ivDown: g.v("vol.down"), extra: g.place("vol.extra"),
    rose: real && day > 0, fell: real && day < 0, sided: sidesAgree(g), wideMost: Math.max(up ?? 0, down ?? 0),
    still: g.settled && times !== null && times < LINES.still && (wide === null || wide < LINES.moved),
    small: g.settled && times !== null && times < LINES.moved && (wide === null || wide < LINES.usual),
    stirred: real && times !== null && times >= LINES.still, moved: real && times !== null && times >= LINES.moved,
  };
}

export const smallDay = (g) => core(g).small;

function plain(g, c, share) {
  const since = g.said("index.since") !== null;
  return { s: over(c.times, LINES.moved, 1.5), ids: ["index.day", share, ...(since ? ["index.since"] : [])], since };
}

const row = (code, base, kinds, sense, said, test, say) => Object.freeze({ code, base, kinds: Object.freeze(kinds), sense: Object.freeze(sense), said, test, say });

export const THEMES = Object.freeze([
  row("broad-rise", 0.45, ["breadth", "index"], { index: 1, stocks: 1 }, "The index rose and most stocks rose with it.",
    (g, c) => c.rose && c.stirred && and(c.up) && c.up >= LINES.broad && { s: mean(over(c.up, LINES.broad, 0.3), over(c.times, 0, LINES.full)), ids: ["index.day", "breadth.up"] },
    (g) => "The rise was broad: most " + g.who + " went up with " + the + "."),
  row("broad-fall", 0.45, ["breadth", "index"], { index: -1, stocks: -1 }, "The index fell and most stocks fell with it.",
    (g, c) => c.fell && c.stirred && and(c.down) && c.down >= LINES.broad && { s: mean(over(c.down, LINES.broad, 0.3), over(c.times, 0, LINES.full)), ids: ["index.day", "breadth.down"] },
    (g) => "The fall was broad: most " + g.who + " went down with " + the + "."),
  row("narrow-rise", 0.72, ["breadth", "index"], { index: 1, stocks: -1 }, "The index rose while fewer than half of stocks did.",
    (g, c) => c.rose && c.stirred && and(c.up) && c.up <= LINES.narrow && { s: mean(over(-c.up, -LINES.narrow, 0.25), over(c.times, 0, LINES.full)), ids: ["index.day", "breadth.up"] },
    (g) => The + " rose while most " + g.who + " did not."),
  row("narrow-fall", 0.72, ["breadth", "index"], { index: -1, stocks: 1 }, "The index fell while more than half of stocks rose.",
    (g, c) => c.fell && c.stirred && and(c.up) && c.up >= LINES.most && { s: mean(over(c.up, LINES.most, 0.25), over(c.times, 0, LINES.full)), ids: ["index.day", "breadth.up"] },
    (g) => The + " fell while most " + g.who + " rose."),
  row("half-rise", 0.58, ["breadth", "index"], { index: 1, stocks: 0 }, "The index rose while only about half of stocks did.",
    (g, c) => c.rose && c.moved && and(c.up) && c.up > LINES.narrow && c.up <= LINES.even && { s: mean(over(-c.up, -LINES.even, LINES.even - LINES.narrow), over(c.times, LINES.moved, 1.5)), ids: ["index.day", "breadth.up"] },
    (g) => The + " rose while only about half of " + g.who + " did."),
  row("half-fall", 0.58, ["breadth", "index"], { index: -1, stocks: 0 }, "The index fell while only about half of stocks did.",
    (g, c) => c.fell && c.moved && and(c.up, c.down) && c.up < LINES.most && c.down >= LINES.evenLow && c.down <= LINES.even && { s: mean(over(-c.down, -LINES.even, LINES.even - LINES.narrow), over(c.times, LINES.moved, 1.5)), ids: ["index.day", "breadth.down"] },
    (g) => The + " fell while only about half of " + g.who + " did."),
  row("plain-rise", 0.36, ["breadth", "index"], { index: 1, stocks: 1 }, "The index rose with a small majority of stocks.",
    (g, c) => c.rose && c.moved && and(c.up) && c.up > LINES.even && c.up < LINES.broad && plain(g, c, "breadth.up"),
    (g, hit) => (hit.since ? The + " made {{index.since}}, and most " + g.who + " rose." : The + " rose with a small majority of " + g.who + ".")),
  row("plain-fall", 0.36, ["breadth", "index"], { index: -1, stocks: -1 }, "The index fell with a small majority of stocks.",
    (g, c) => c.fell && c.moved && and(c.down) && c.down > LINES.even && c.down < LINES.broad && plain(g, c, "breadth.down"),
    (g, hit) => (hit.since ? The + " made {{index.since}}, and most " + g.who + " fell." : The + " fell with a small majority of " + g.who + ".")),
  row("rise-unpaid", 0.74, ["tide", "index"], { index: 1, premium: -1 }, "The index rose while net option premium did not follow.",
    (g, c) => { const away = and(c.net) && c.net < 0; return c.rose && c.moved && and(c.paid, c.year) && c.year <= (away ? 0.5 : LINES.lean) && { s: mean(over(-c.year, -0.5, 0.45), over(c.agree ?? 0.5, 0.5, 0.4)), ids: ["index.day", "tide.net", "tide.year"], low: !away }; },
    (g, hit) => The + (hit.low ? " rose, and option premium hardly followed." : " rose while option premium leaned the other way.")),
  row("fall-bought", 0.74, ["tide", "index"], { index: -1, premium: 1 }, "The index fell while net option premium leaned bullish.",
    (g, c) => c.fell && c.moved && and(c.net, c.year) && c.net > 0 && c.year >= 0.5 && { s: mean(over(c.year, 0.5, 0.45), over(c.agree ?? 0.5, 0.5, 0.4)), ids: ["index.day", "tide.net", "tide.year"] },
    () => The + " fell while option premium leaned bullish."),
  row("premium-alone", 0.68, ["tide", "index"], { premium: 0 }, "Net option premium took a clear side while the index barely moved.",
    (g, c) => c.still && and(c.net, c.year) && (c.net > 0 ? c.year >= LINES.alone : c.year <= LINES.aloneLow) && { s: over(Math.abs(c.year - 0.5), 0.35, 0.15), ids: ["index.times", "tide.net", "tide.year"], way: wayOf(c.net) },
    (g, hit) => "Option premium leaned " + leaned(hit) + " on a day " + the + " barely moved."),
  row("premium-with", 0.5, ["tide", "index"], { premium: 0, index: 0 }, "Net option premium went the index's way, further than on nine days in ten.",
    (g, c) => c.moved && and(c.net, c.year) && wayOf(c.net) === wayOf(c.day) && (c.day > 0 ? c.year >= LINES.high : c.year <= LINES.low) && { s: mean(over(Math.abs(c.year - 0.5), 0.4, 0.1), over(c.times, LINES.moved, 1.5)), ids: ["index.day", "tide.net", "tide.year"], way: wayOf(c.day) },
    (g, hit) => "Option premium went with the " + (hit.way > 0 ? "rise" : "fall") + ", harder than on nine days in ten."),
  row("premium-ran", 0.66, ["tide", "index"], { premium: 0 }, "Net option premium ran one way into the close while the index did not follow.",
    (g, c) => {
      const run = g.v("tide.run"), times = g.v("tide.runTimes"), at = g.v("tide.range");
      if (!g.settled || !and(run, times, at, c.day) || times < LINES.run || (at > LINES.sessionEdge && at < 1 - LINES.sessionEdge)) return false;
      const with_ = c.stirred && wayOf(run) === wayOf(c.day);
      return !with_ && { s: over(times, LINES.run, 2), ids: ["index.day", "tide.net", "tide.run", run < 0 ? "tide.high" : "tide.low", run < 0 ? "tide.highAt" : "tide.lowAt"], way: wayOf(run), held: !c.stirred };
    },
    (g, hit) => "Option premium " + (hit.way > 0 ? "climbed" : "slid") + " into the close while " + the + (hit.held ? " held." : hit.way > 0 ? " fell." : " rose.")),
  row("vol-with-rise", 0.74, ["vol", "index"], { index: 1, vol: 1 }, "Implied volatility rose with the index.",
    (g, c) => c.rose && c.stirred && and(c.iv, c.ivUp) && c.iv >= LINES.iv && c.ivUp >= LINES.ivMost && { s: mean(over(c.iv, LINES.iv, 1.5), over(c.ivUp, LINES.ivMost, 0.3)), ids: ["index.day", "vol.median", "vol.up"] },
    () => The + " rose, and options priced more movement, not less."),
  row("calm-fall", 0.74, ["vol", "index"], { index: -1, vol: -1 }, "Implied volatility fell with the index.",
    (g, c) => c.fell && c.stirred && and(c.iv, c.ivDown) && c.iv <= -LINES.iv && c.ivDown >= LINES.ivMost && { s: mean(over(-c.iv, LINES.iv, 1.5), over(c.ivDown, LINES.ivMost, 0.3)), ids: ["index.day", "vol.median", "vol.down"] },
    () => The + " fell, and options priced less movement, not more."),
  row("vol-alone", 0.72, ["vol", "index"], { vol: 1 }, "Implied volatility rose widely while the index barely moved.",
    (g, c) => c.still && and(c.iv, c.ivUp) && c.iv >= LINES.ivLarge && c.ivUp >= LINES.ivWide && (c.extra === null || c.extra >= LINES.odd) && { s: mean(over(c.iv, LINES.ivLarge, 2), over(c.ivUp, LINES.ivWide, 0.25)), ids: ["index.times", "vol.median", "vol.up"] },
    () => "Options priced more movement on a day " + the + " barely moved."),
  row("relief", 0.56, ["vol", "index"], { index: 1, vol: -1 }, "Implied volatility fell further than a rise of that size usually brings.",
    (g, c) => c.rose && c.moved && and(c.iv, c.ivDown, c.extra) && c.iv <= -LINES.iv && c.ivDown >= LINES.ivMost && 1 - c.extra >= LINES.odd && { s: mean(over(1 - c.extra, LINES.odd, 0.2), over(-c.iv, LINES.iv, 2.5)), ids: ["index.day", "vol.median", "vol.down", "vol.extra"] },
    () => "Implied volatility fell more than such a rise in " + the + " usually brings."),
  row("stress", 0.6, ["vol", "index"], { index: -1, vol: 1 }, "Implied volatility rose further than a fall of that size usually brings.",
    (g, c) => c.fell && c.moved && and(c.iv, c.ivUp, c.extra) && c.iv >= LINES.iv && c.ivUp >= LINES.ivMost && c.extra >= LINES.odd && { s: mean(over(c.extra, LINES.odd, 0.2), over(c.iv, LINES.iv, 2.5)), ids: ["index.day", "vol.median", "vol.up", "vol.extra"] },
    () => "Implied volatility rose more than such a fall in " + the + " usually brings."),
  row("pinned", 0.62, ["dealers", "index"], { gamma: 1 }, "The index barely moved with dealers long gamma at both closes and the flip well below.",
    (g, c) => { const gap = g.v("dealers.spyGap"); return c.still && gap !== null && gap >= LINES.gap && gammaKept(g, 1) && { s: over(gap, LINES.gap, 2), ids: ["index.times", "dealers.spyGamma", "dealers.spyBefore", "dealers.spyGap"] }; },
    () => The + " barely moved, with dealers long SPY gamma at both closes."),
  row("short-gamma", 0.66, ["dealers", "index"], { gamma: -1 }, "SPY moved further than usual with dealers short gamma at both closes.",
    (g) => { const times = g.v("index.spyTimes"), month = g.v("index.spyMonth"), day = g.v("index.spyDay"); return and(times, month, day) && Math.abs(day) >= LINES.little && times >= LINES.far && month >= LINES.far && gammaKept(g, -1) && { s: over(times, LINES.far, 1.5), ids: ["index.spyDay", "index.spyTimes", "index.spyMonth", "dealers.spyGamma", "dealers.spyBefore"], way: wayOf(day) }; },
    (g, hit) => "SPY " + (hit.way > 0 ? "rose" : "fell") + " further than usual, with dealers short gamma at both closes."),
  row("rotation", 0.62, ["sectors", "index"], { best: 1, worst: -1 }, "Sectors went separate ways while the index made a small move.",
    (g, c) => { const p = g.place("sectors.spread"), hi = g.v("sectors.bestDay"), lo = g.v("sectors.worstDay"); return c.small && and(p, hi, lo) && p >= LINES.odd && hi >= LINES.side && lo <= -LINES.side && (c.up === null || Math.abs(c.up - 0.5) <= 0.5 - LINES.middle) && { s: over(p, LINES.odd, 0.2), ids: ["index.times", "sectors.bestDay", "sectors.worstDay", "sectors.spread"], still: c.times < LINES.still }; },
    (g, hit) => "Sectors went separate ways while " + the + (hit.still ? " barely moved." : " made a small move.")),
  row("one-name", 0.7, ["breadth", "index"], { index: 0 }, "One name made more of the day than chance would give the first name.",
    (g, c) => { const share = g.v("breadth.leadShare"), p = g.v("breadth.leadPlace"), t = g.said("breadth.lead"); return g.settled && c.stirred && c.sided && and(share, p, t) && p >= LINES.chance && c.wideMost < LINES.broad && { s: over(p, LINES.chance, 0.1), ids: ["index.day", "breadth.lead", "breadth.leadShare", "breadth.leadDay", "breadth.leadChance"], way: wayOf(c.day) }; },
    (g, hit) => "The " + (hit.way > 0 ? "rise" : "fall") + " leaned on one name, {{breadth.lead}}."),
  row("sector-against", 0.66, ["sectors", "index"], { turn: 0 }, "A large sector's option premium leaned against its stocks, further than it usually does.",
    (g, c) => {
      const hit = turned(g, LINES.turnMove), t = g.said("sectors.turn");
      if (!hit || !and(c.day)) return false;
      const lead = c.stirred && ((hit.way > 0 && c.rose && g.said("sectors.best") === t && hit.move >= c.day) || (hit.way < 0 && c.fell && g.said("sectors.worst") === t && hit.move <= c.day));
      return { less: lead ? 0 : LINES.aside, s: mean(over(hit.p, LINES.odd, 0.2), over(Math.abs(hit.move), LINES.turnMove, 0.03)), ids: ["index.day", "sectors.turn", "sectors.turnDay", "sectors.turnNet", "sectors.turnLean"], lead, way: hit.way };
    },
    (g, hit) => (hit.lead ? "{{sectors.turn}} led the " + (hit.way > 0 ? "rise" : "fall") + ", and its option premium leaned the other way." : "{{sectors.turn}} stocks " + (hit.way > 0 ? "rose" : "fell") + ", and their option premium leaned the other way.")),
  row("quiet", 0.4, ["index", "vol"], {}, "The index, breadth, premium and volatility all stayed near the middle.",
    (g, c) => c.still && and(c.up, c.iv, c.year) && Math.abs(c.up - 0.5) <= 0.1 && Math.abs(c.iv) < LINES.iv && c.year >= LINES.quietLow && c.year <= LINES.quietHigh && { s: 1 - over(c.times, 0, LINES.still), ids: ["index.times", "breadth.up", "vol.median", "tide.year"] },
    () => "A quiet day: " + the + ", premium and volatility stayed near the middle."),
  row("event-ahead", 0.48, ["calendar", "index"], {}, "A small day in front of a major release.",
    (g, c) => { const wait = g.v("calendar.releaseIn"), what = g.said("calendar.release"); return c.small && and(wait, what) && wait <= LINES.release && { s: 1 - over(c.times, 0, LINES.moved), ids: ["index.times", "calendar.release", "calendar.releaseIn", "calendar.releaseAt"] }; },
    () => "A small day in front of {{calendar.release}}."),
]);

function leaned(hit) { return hit.way > 0 ? "bullish" : "bearish"; }

function turned(g, least) {
  const lean = g.v("sectors.turnLean"), place = g.place("sectors.turnLean"), move = g.v("sectors.turnDay"), net = g.v("sectors.turnNet");
  if (!and(lean, place, move, net, g.said("sectors.turn")) || Math.abs(move) < least || wayOf(net) !== -wayOf(move)) return null;
  const p = lean > 0 ? place : 1 - place;
  return p >= LINES.odd ? { p, move, way: wayOf(move) } : null;
}

export const THEME_CODES = Object.freeze(THEMES.map((t) => t.code));
export const themeOf = (code) => THEMES.find((t) => t.code === code) || null;

export function heldCodes(reader) {
  const c = core(reader);
  return THEMES.filter((t) => t.test(reader, c)).map((t) => t.code);
}

export function heldThemes(dossier, reader = marketReader(dossier)) {
  const c = core(reader), out = [], past = pastOn(dossier);
  THEMES.forEach((t, i) => {
    const hit = t.test(reader, c), rate = hit ? oftenOf(past, [t.code]) : null;
    if (!hit || (rate && rate.k > LINES.often * rate.n)) return;
    const { s, ids, less = 0, ...rest } = hit;
    out.push({ code: t.code, weight: Math.round(1000 * (t.base - less + 0.24 * clamp(s))) / 1000, ids, said: t.said, kinds: t.kinds, hit: rest, i });
  });
  return out.sort((a, b) => b.weight - a.weight || a.i - b.i).map(({ i, ...t }) => t);
}

export const thesisOf = (theme, reader) => themeOf(theme.code).say(reader, theme.hit || {});

const HEADS = Object.freeze({
  "short-gamma": (g, hit) => "SPY " + (hit.way > 0 ? "rose" : "fell") + " further than usual with dealers short gamma",
  pinned: () => The + " barely moved with dealers long gamma",
  "broad-rise": (g) => The + " rose with most " + g.who,
  "broad-fall": (g) => The + " fell with most " + g.who,
  "narrow-rise": (g) => The + " rose while most " + g.who + " did not",
  "narrow-fall": (g) => The + " fell while most " + g.who + " rose",
  "half-rise": (g) => The + " rose with only about half of " + g.who,
  "half-fall": (g) => The + " fell with only about half of " + g.who,
  "rise-unpaid": (g, hit) => The + (hit.low ? " rose while option premium hardly followed" : " rose while option premium leaned the other way"),
  "fall-bought": () => The + " fell while option premium leaned bullish",
  "premium-with": (g, hit) => "Option premium leaned hard with " + the + "'s " + (hit.way > 0 ? "rise" : "fall"),
  "premium-alone": (g, hit) => "Option premium leaned " + leaned(hit) + " while " + the + " barely moved",
});
const TAILS = Object.freeze({
  "broad-rise": (hit, g) => "and most " + g.who + " rose with it", "broad-fall": (hit, g) => "and most " + g.who + " fell with it", "narrow-rise": (hit, g) => "though most " + g.who + " did not", "narrow-fall": (hit, g) => "though most " + g.who + " rose", "half-rise": (hit, g) => "though only about half of " + g.who + " rose", "half-fall": (hit, g) => "though only about half of " + g.who + " fell",
  "rise-unpaid": (hit, g, on) => on + (hit.low ? " option premium hardly followed" : " option premium leaned the other way"), "fall-bought": (hit, g, on) => on + " option premium leaned bullish", "premium-with": () => "and option premium leaned hard the same way", "premium-alone": (hit) => "though option premium leaned " + leaned(hit),
  "vol-with-rise": () => "and options priced more movement, not less", "calm-fall": () => "and options priced less movement, not more", relief: () => "and implied volatility fell more than usual", stress: () => "and implied volatility rose more than usual", "vol-alone": () => "though options priced more movement",
});
const LEAD = Object.freeze(Object.keys(HEADS));
const DOUBTED = /^(?:narrow|half)-/;

export function duetOf(held, reader) {
  const [first, ...rest] = held;
  if (!first) return null;
  for (const second of rest) {
    const pair = [first, second].sort((a, b) => (LEAD.indexOf(a.code) + 1 || 99) - (LEAD.indexOf(b.code) + 1 || 99)), [head, tail] = pair;
    if (!HEADS[head.code] || !TAILS[tail.code] || head.kinds[0] === tail.kinds[0]) continue;
    if (head.code === "short-gamma" && reader.v("index.day") !== null && wayOf(reader.v("index.day")) !== head.hit.way) continue;
    const raw = HEADS[head.code](reader, head.hit || {}) + ", " + TAILS[tail.code](tail.hit || {}, reader, DOUBTED.test(head.code) ? "and" : "but") + ".";
    if (wordsOf(raw) <= LINES.duetWords) return { raw, also: second, order: [head.code, tail.code] };
  }
  return null;
}

const clash = (code, base, kinds, same, test, say) => Object.freeze({ code, base, kinds: Object.freeze(kinds), ...(Array.isArray(same) ? { same: Object.freeze(same) } : same), test, say });
const only = (...codes) => Object.freeze({ same: Object.freeze([]), only: Object.freeze(codes) });

export const TENSIONS = Object.freeze([
  clash("premium-against", 0.7, ["tide", "index"], ["rise-unpaid", "fall-bought", "premium-alone", "premium-ran"],
    (g, c) => c.stirred && and(c.net, c.year, c.day) && wayOf(c.net) === -wayOf(c.day) && (c.day > 0 ? c.year <= 0.5 : c.year >= 0.5) && { s: over(Math.abs(c.year - 0.5), 0, 0.5), ids: ["tide.net", "tide.year"] },
    (g) => "Net option premium " + g.at + " {{tide.net}}, against the index."),
  clash("breadth-against", 0.72, ["breadth", "index"], ["narrow-rise", "narrow-fall"],
    (g, c) => c.stirred && and(c.up, c.down) && (c.rose ? c.up <= LINES.narrow : c.fell && c.up >= LINES.most) && { s: over(Math.abs(c.up - 0.5), 0, 0.3), ids: ["breadth.up"], rose: c.rose },
    (g, hit) => (hit.rose ? "Only {{breadth.up}} " + ofWhom(g) + " rose with it." : "Even so, {{breadth.up}} " + ofWhom(g) + " rose.")),
  clash("vol-against", 0.68, ["vol", "index"], ["vol-with-rise", "calm-fall", "vol-alone"],
    (g, c) => c.stirred && and(c.iv, c.day) && Math.abs(c.iv) >= LINES.iv && wayOf(c.iv) === wayOf(c.day) && { s: over(Math.abs(c.iv), LINES.iv, 1.5), ids: ["vol.median"], way: wayOf(c.iv) },
    (g, hit) => "Implied volatility " + (hit.way > 0 ? "rose" : "fell") + " with the index, a median change of {{vol.median}}."),
  clash("vol-stirs", 0.66, ["vol", "index"], ["vol-alone"],
    (g, c) => c.still && and(c.iv, c.ivUp) && c.iv >= LINES.iv && c.ivUp >= LINES.ivMost && { s: over(c.iv, LINES.iv, 1.5), ids: ["vol.median", "vol.up"] },
    (g) => "Implied volatility still rose at {{vol.up}} " + ofWhom(g) + "."),
  clash("five-names", 0.6, ["five", "index"], ["one-name"],
    (g, c) => { const p = g.v("breadth.fivePlace"), lead = (g.v("breadth.leadPlace") ?? 0) >= LINES.chance && g.said("breadth.lead") !== null && g.v("breadth.leadShare") !== null; return c.stirred && c.sided && and(g.v("breadth.five"), g.v("breadth.fiveChance"), p) && p >= LINES.chance && { s: over(p, LINES.chance, 0.1), ids: ["breadth.five", "breadth.fiveChance", ...(lead ? ["breadth.lead", "breadth.leadShare"] : [])], way: wayOf(c.day), lead }; },
    (g, hit) => "Five names made {{breadth.five}} of all the value " + (hit.way > 0 ? "gained" : "lost") + ", against {{breadth.fiveChance}} by chance." + (hit.lead ? " {{breadth.lead}} alone made {{breadth.leadShare}}." : "")),
  clash("sector-turn", 0.58, ["turn", "tide"], ["sector-against"],
    (g) => { const hit = turned(g, LINES.turnSmall); return hit && { s: over(hit.p, LINES.odd, 0.2), ids: ["sectors.turn", "sectors.turnNet", "sectors.turnDay"], way: hit.way }; },
    (g, hit) => "{{sectors.turn}} stocks " + (hit.way > 0 ? "rose" : "fell") + " {{sectors.turnDay}}, and the sector's net premium " + g.at + " {{sectors.turnNet}}."),
  clash("side-held", 0.5, ["sectors", "index"], ["rotation"],
    (g, c) => { const id = c.moved ? (c.fell ? "sectors.ahead" : "sectors.behind") : null, day = id ? g.v(c.fell ? "sectors.bestDay" : "sectors.worstDay") : null, p = id ? g.place(id) : null; return and(day, p) && p >= LINES.odd && wayOf(day) === -wayOf(c.day) && Math.abs(day) >= LINES.side && { s: over(p, LINES.odd, 0.2), ids: c.fell ? ["sectors.best", "sectors.bestDay"] : ["sectors.worst", "sectors.worstDay"], fell: c.fell }; },
    (g, hit) => (hit.fell ? "{{sectors.best}} still rose {{sectors.bestDay}}." : "{{sectors.worst}} still fell {{sectors.worstDay}}.")),
  clash("premium-leans", 0.62, ["tide", "index"], only("rotation", "pinned", "vol-alone", "event-ahead"),
    (g, c) => and(c.net, c.year) && (c.net > 0 ? c.year >= LINES.side75 : c.year <= LINES.side25) && { s: over(Math.abs(c.year - 0.5), 0.25, 0.25), ids: ["tide.net", "tide.year"], way: wayOf(c.net) },
    (g, hit) => "Net option premium still leaned " + leaned(hit) + " at {{tide.net}}, the {{tide.year}} of its year."),
  clash("premium-whole", 0.6, ["tide", "index"], only("sector-against"),
    (g, c) => c.stirred && and(c.net, c.year, c.day) && wayOf(c.net) === wayOf(c.day) && (c.day > 0 ? c.year >= 0.5 : c.year <= 0.5) && { s: over(Math.abs(c.year - 0.5), 0, 0.5), ids: ["tide.net", "tide.year"] },
    () => "The whole market's net premium still went with the index, at {{tide.net}}."),
  clash("fund-against", 0.66, ["funds", "index"], [],
    (g, c) => { const r = c.stirred && c.day !== null ? fundMoved(g, LINES.fund) : null; return r !== null && wayOf(r.sum) === -wayOf(c.day) && { s: over(Math.abs(r.p - 0.5), LINES.fund - 0.5, 0.1), ids: ["funds." + r.k + "Sum", "funds." + r.k + "Place"], fund: r }; },
    (g, hit) => fundSaid(hit.fund)),
  clash("month-louder", 0.5, ["term", "index"], only("pinned", "quiet", "relief", "calm-fall", "event-ahead"),
    (g) => { const gap = g.v("vol.premium"); return gap !== null && gap <= -LINES.realised && g.has("vol.spy", "vol.past") && { s: over(-gap, LINES.realised, 12), ids: ["vol.spy", "vol.past"] }; },
    () => "SPY's options price {{vol.spy}} volatility after a month that realised {{vol.past}}."),
  clash("tide-turned", 0.52, ["path", "index"], ["premium-ran", "rise-unpaid", "fall-bought"],
    (g, c) => { const at = g.v("tide.range"), low = g.v("tide.low"), high = g.v("tide.high"), times = g.v("tide.runTimes"); return g.settled && c.stirred && and(at, low, high, times, c.day) && times >= LINES.ranFar && ((c.day > 0 && at <= LINES.sessionEdge) || (c.day < 0 && at >= 1 - LINES.sessionEdge)) && { s: 0.5, ids: c.day > 0 ? ["tide.low", "tide.lowAt"] : ["tide.high", "tide.highAt"], rose: c.day > 0 }; },
    (g, hit) => (hit.rose ? "Net premium still ended near its session low, {{tide.low}} at {{tide.lowAt}}." : "Net premium still ended near its session high, {{tide.high}} at {{tide.highAt}}.")),
  clash("gamma-loud", 0.56, ["dealers", "index"], ["short-gamma"],
    (g, c) => c.still && gammaKept(g, -1) && { s: 0.5, ids: ["dealers.spyGamma", "dealers.spyBefore"] },
    () => "Dealers were short SPY gamma, and " + the + " still barely moved."),
]);

export function heldTensions(dossier, codes, reader = marketReader(dossier)) {
  const c = core(reader), told = list(codes), out = [];
  TENSIONS.forEach((t, i) => {
    if (t.only && !t.only.includes(told[0])) return;
    const hit = t.test(reader, c);
    if (!hit) return;
    const { s, ids, ...rest } = hit;
    out.push({ code: t.code, weight: Math.round(1000 * (t.base + 0.24 * clamp(s))) / 1000, ids, kinds: t.kinds, raw: t.say(reader, rest), said: told.some((x) => t.same.includes(x)), context: Boolean(t.only), i });
  });
  return out.sort((a, b) => b.weight - a.weight || a.i - b.i).map(({ i, ...t }) => t);
}
