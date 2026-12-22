import { marketIndex } from "./flows-market-dossier.js";

export const LINES = Object.freeze({
  still: 0.35, moved: 0.7, usual: 1, full: 2,
  broad: 0.62, half: 0.5, most: 0.52, narrow: 0.48, even: 0.55, evenLow: 0.45,
  high: 0.85, low: 0.15, lean: 0.35, quietLow: 0.2, quietHigh: 0.8, side75: 0.75, side25: 0.25,
  iv: 0.3, ivMost: 0.6, ivLarge: 1, ivWide: 0.7, ivAll: 0.9,
  five: 0.4, fiveTimes: 1.6, name: 0.25, nameTimes: 3,
  spread: 2, side: 0.005, middle: 0.35,
  turnShare: 0.2, turnMove: 0.01, turnSmall: 0.12,
  gap: 0.5, size: 1, group: 1.2,
  realised: 5, corr: 0.12, sessionEdge: 0.12, run: 1.2, ranFar: 0.6, started: 0.1, speck: 0.0005,
  release: 1, fund: 2, fundSaid: 1.5, aside: 0.25,
});

const list = (v) => (Array.isArray(v) ? v : []);
const wayOf = (v) => (v > 0 ? 1 : v < 0 ? -1 : 0);
const clamp = (v) => Math.max(0, Math.min(1, v));
const over = (v, line, span) => clamp((v - line) / span);
const mean = (...xs) => xs.reduce((a, x) => a + x, 0) / xs.length;

export function marketReader(dossier) {
  const index = marketIndex(dossier);
  const usable = (id, min) => { const f = index.get(id); return f && f.here && f.grade >= min ? f : null; };
  const label = dossier.label || "index", the = label === "QQQ" ? "QQQ" : "the index", live = dossier.slot === "mid" || dossier.slot === "close";
  return {
    index, slot: dossier.slot, settled: dossier.slot !== "mid", who: live ? "live names" : "stocks", one: live ? "live name" : "stock", label, the, The: label === "QQQ" ? "QQQ" : "The index", own: label === "QQQ" ? "QQQ" : "The " + label, at: dossier.slot === "mid" ? "stands at" : "closed at", end: dossier.slot === "mid" ? "stand" : "finished",
    v: (id, min = 2) => { const f = usable(id, min); return f && typeof f.v === "number" ? f.v : null; },
    said: (id, min = 2) => { const f = usable(id, min); return f && typeof f.v === "string" ? f.v : null; },
    has: (...ids) => ids.every((id) => usable(id, 2) !== null),
    any: (id) => index.get(id) || null,
  };
}

const and = (...xs) => xs.every((x) => x !== null && x !== undefined);

export function fundMoved(g, line, names = ["spy", "qqq"]) {
  const usable = (id) => { const f = g.any(id); return f && f.grade >= 2 && typeof f.v === "number" ? f.v : null; };
  return names.map((k) => ({ k, z: usable("funds." + k + "Place"), sum: usable("funds." + k + "Sum") })).filter((r) => and(r.z, r.sum) && Math.abs(r.z) >= line && wayOf(r.z) === wayOf(r.sum)).sort((a, b) => Math.abs(b.z) - Math.abs(a.z))[0] || null;
}

export const fundSaid = (r) => r.k.toUpperCase() + (r.sum < 0 ? " lost {{funds." + r.k + "Sum}} to redemptions in four weeks, {{funds." + r.k + "Place}} under its year." : " added {{funds." + r.k + "Sum}} of new shares in four weeks, {{funds." + r.k + "Place}} over its year.");

export function sidesAgree(g) {
  const lead = g.v("breadth.leadDay"), day = g.v("index.day");
  return and(lead, day) && day !== 0 && wayOf(lead) === wayOf(day);
}

function core(g) {
  const day = g.v("index.day"), times = g.v("index.times"), net = g.v("tide.net"), up = g.v("breadth.up"), down = g.v("breadth.down");
  return {
    day, times, up, down, net, year: g.v("tide.year"), agree: g.v("tide.agree"), iv: g.v("vol.median"), ivUp: g.v("vol.up"), ivDown: g.v("vol.down"),
    rose: day !== null && day > 0, fell: day !== null && day < 0, wide: g.v("index.spyTimes"), sided: sidesAgree(g),
    get still() { return g.settled && times !== null && times < LINES.still && (this.wide === null || this.wide < LINES.moved); },
    get small() { return g.settled && times !== null && times < LINES.moved && (this.wide === null || this.wide < LINES.usual); },
    stirred: times !== null && times >= LINES.still, moved: times !== null && times >= LINES.moved,
  };
}

export const smallDay = (g) => core(g).small;

function plain(g, c, share) {
  const since = g.said("index.since") !== null;
  return { s: over(c.times, LINES.moved, 1.5), ids: ["index.day", share, ...(since ? ["index.since"] : [])], since };
}

const priced = (way, all) => (all ? "priced " + way + " movement almost everywhere" : "broadly priced " + way + " movement");

const row = (code, base, kinds, sense, said, test, say) => Object.freeze({ code, base, kinds: Object.freeze(kinds), sense: Object.freeze(sense), said, test, say });

export const THEMES = Object.freeze([
  row("broad-rise", 0.45, ["breadth", "index"], { index: 1, stocks: 1 }, "The index rose and most stocks rose with it.",
    (g, c) => c.rose && c.stirred && and(c.up) && c.up >= LINES.broad && { s: mean(over(c.up, LINES.broad, 0.3), over(c.times, 0, LINES.full)), ids: ["index.day", "breadth.up"] },
    (g) => "The rise was broad: most " + g.who + " went up with " + g.the + "."),
  row("broad-fall", 0.45, ["breadth", "index"], { index: -1, stocks: -1 }, "The index fell and most stocks fell with it.",
    (g, c) => c.fell && c.stirred && and(c.down) && c.down >= LINES.broad && { s: mean(over(c.down, LINES.broad, 0.3), over(c.times, 0, LINES.full)), ids: ["index.day", "breadth.down"] },
    (g) => "The fall was broad: most " + g.who + " went down with " + g.the + "."),
  row("narrow-rise", 0.72, ["breadth", "index"], { index: 1, stocks: -1 }, "The index rose while fewer than half of stocks did.",
    (g, c) => c.rose && c.stirred && and(c.up) && c.up <= LINES.narrow && { s: mean(over(-c.up, -LINES.narrow, 0.25), over(c.times, 0, LINES.full)), ids: ["index.day", "breadth.up"] },
    (g) => g.The + " rose while most " + g.who + " did not."),
  row("narrow-fall", 0.72, ["breadth", "index"], { index: -1, stocks: 1 }, "The index fell while more than half of stocks rose.",
    (g, c) => c.fell && c.stirred && and(c.up) && c.up >= LINES.most && { s: mean(over(c.up, LINES.most, 0.25), over(c.times, 0, LINES.full)), ids: ["index.day", "breadth.up"] },
    (g) => g.The + " fell while most " + g.who + " rose."),
  row("half-rise", 0.58, ["breadth", "index"], { index: 1, stocks: 0 }, "The index rose while only about half of stocks did.",
    (g, c) => c.rose && c.moved && and(c.up) && c.up > LINES.narrow && c.up <= LINES.even && { s: mean(over(-c.up, -LINES.even, LINES.even - LINES.narrow), over(c.times, LINES.moved, 1.5)), ids: ["index.day", "breadth.up"] },
    (g) => g.The + " rose while only about half of " + g.who + " did."),
  row("half-fall", 0.58, ["breadth", "index"], { index: -1, stocks: 0 }, "The index fell while only about half of stocks did.",
    (g, c) => c.fell && c.moved && and(c.up, c.down) && c.up < LINES.most && c.down >= LINES.evenLow && c.down <= LINES.even && { s: mean(over(-c.down, -LINES.even, LINES.even - LINES.narrow), over(c.times, LINES.moved, 1.5)), ids: ["index.day", "breadth.down"] },
    (g) => g.The + " fell while only about half of " + g.who + " did."),
  row("plain-rise", 0.36, ["breadth", "index"], { index: 1, stocks: 1 }, "The index rose with a small majority of stocks.",
    (g, c) => c.rose && c.moved && and(c.up) && c.up > LINES.even && c.up < LINES.broad && plain(g, c, "breadth.up"),
    (g, hit) => (hit.since ? g.The + " made {{index.since}}, and most " + g.who + " rose." : g.The + " rose with a small majority of " + g.who + ".")),
  row("plain-fall", 0.36, ["breadth", "index"], { index: -1, stocks: -1 }, "The index fell with a small majority of stocks.",
    (g, c) => c.fell && c.moved && and(c.down) && c.down > LINES.even && c.down < LINES.broad && plain(g, c, "breadth.down"),
    (g, hit) => (hit.since ? g.The + " made {{index.since}}, and most " + g.who + " fell." : g.The + " fell with a small majority of " + g.who + ".")),
  row("rise-unpaid", 0.74, ["tide", "index"], { index: 1, premium: -1 }, "The index rose while net option premium did not follow.",
    (g, c) => c.rose && c.moved && and(c.net, c.year) && (c.net < 0 || c.year <= LINES.lean) && c.year <= 0.5 && { s: mean(over(-c.year, -0.5, 0.45), over(c.agree ?? 0.5, 0.5, 0.4)), ids: ["index.day", "tide.net", "tide.year"], low: c.net >= 0 },
    (g, hit) => g.The + (hit.low ? " rose, and option premium hardly followed." : " rose while option premium leaned the other way.")),
  row("fall-bought", 0.74, ["tide", "index"], { index: -1, premium: 1 }, "The index fell while net option premium leaned bullish.",
    (g, c) => c.fell && c.moved && and(c.net, c.year) && c.net > 0 && c.year >= 0.5 && { s: mean(over(c.year, 0.5, 0.45), over(c.agree ?? 0.5, 0.5, 0.4)), ids: ["index.day", "tide.net", "tide.year"] },
    (g) => g.The + " fell while option premium leaned bullish."),
  row("premium-alone", 0.68, ["tide", "index"], { premium: 0 }, "Net option premium took a clear side while the index barely moved.",
    (g, c) => c.still && and(c.net, c.year) && (c.year >= LINES.high || c.year <= LINES.low) && { s: over(Math.abs(c.year - 0.5), 0.35, 0.15), ids: ["index.times", "tide.net", "tide.year"], way: wayOf(c.net) },
    (g, hit) => "Option premium leaned " + (hit.way > 0 ? "bullish" : "bearish") + " on a day " + g.the + " barely moved."),
  row("premium-with", 0.5, ["tide", "index"], { premium: 0, index: 0 }, "Net option premium went the index's way, further than on most days.",
    (g, c) => c.moved && and(c.net, c.year, c.day) && wayOf(c.net) === wayOf(c.day) && (c.day > 0 ? c.year >= LINES.high : c.year <= LINES.low) && { s: mean(over(Math.abs(c.year - 0.5), 0.35, 0.15), over(c.times, LINES.moved, 1.5)), ids: ["index.day", "tide.net", "tide.year"], way: wayOf(c.day) },
    (g, hit) => "Option premium pressed the same way as the " + (hit.way > 0 ? "rise" : "fall") + ", harder than on most days."),
  row("premium-ran", 0.66, ["tide", "index"], { premium: 0 }, "Net option premium ran one way into the close while the index did not follow.",
    (g, c) => {
      const run = g.v("tide.run"), times = g.v("tide.runTimes"), at = g.v("tide.range");
      if (!g.settled || !and(run, times, at, c.day) || times < LINES.run || (at > LINES.sessionEdge && at < 1 - LINES.sessionEdge)) return false;
      const with_ = c.stirred && wayOf(run) === wayOf(c.day);
      return !with_ && { s: over(times, LINES.run, 2), ids: ["index.day", "tide.net", "tide.run", run < 0 ? "tide.high" : "tide.low", run < 0 ? "tide.highAt" : "tide.lowAt"], way: wayOf(run), held: !c.stirred };
    },
    (g, hit) => "Option premium " + (hit.way > 0 ? "climbed" : "slid") + " into the close while " + g.the + (hit.held ? " held." : hit.way > 0 ? " fell." : " rose.")),
  row("vol-with-rise", 0.74, ["vol", "index"], { index: 1, vol: 1 }, "Implied volatility rose with the index.",
    (g, c) => c.rose && c.stirred && and(c.iv, c.ivUp) && c.iv >= LINES.iv && c.ivUp >= LINES.ivMost && { s: mean(over(c.iv, LINES.iv, 1.5), over(c.ivUp, LINES.ivMost, 0.3)), ids: ["index.day", "vol.median", "vol.up"] },
    (g) => g.The + " rose, and options priced more movement, not less."),
  row("calm-fall", 0.74, ["vol", "index"], { index: -1, vol: -1 }, "Implied volatility fell with the index.",
    (g, c) => c.fell && c.stirred && and(c.iv, c.ivDown) && c.iv <= -LINES.iv && c.ivDown >= LINES.ivMost && { s: mean(over(-c.iv, LINES.iv, 1.5), over(c.ivDown, LINES.ivMost, 0.3)), ids: ["index.day", "vol.median", "vol.down"] },
    (g) => g.The + " fell, and options priced less movement, not more."),
  row("vol-alone", 0.72, ["vol", "index"], { vol: 1 }, "Implied volatility rose widely while the index barely moved.",
    (g, c) => c.still && and(c.iv, c.ivUp) && c.iv >= LINES.ivLarge && c.ivUp >= LINES.ivWide && { s: mean(over(c.iv, LINES.ivLarge, 2), over(c.ivUp, LINES.ivWide, 0.25)), ids: ["index.times", "vol.median", "vol.up"] },
    (g) => "Options priced more movement on a day " + g.the + " barely moved."),
  row("relief", 0.52, ["vol", "index"], { index: 1, vol: -1 }, "The rise came with a wide fall in implied volatility.",
    (g, c) => c.rose && c.moved && and(c.iv, c.ivDown) && c.iv <= -LINES.ivLarge && c.ivDown >= LINES.ivWide && { s: mean(over(-c.iv, LINES.ivLarge, 2), over(c.ivDown, LINES.ivWide, 0.25)), ids: ["index.day", "vol.median", "vol.down"], all: c.ivDown >= LINES.ivAll },
    (g, hit) => g.The + " rose, and options " + priced("less", hit.all) + "."),
  row("stress", 0.55, ["vol", "index"], { index: -1, vol: 1 }, "The fall came with a wide rise in implied volatility.",
    (g, c) => c.fell && c.moved && and(c.iv, c.ivUp) && c.iv >= LINES.ivLarge && c.ivUp >= LINES.ivWide && { s: mean(over(c.iv, LINES.ivLarge, 2), over(c.ivUp, LINES.ivWide, 0.25)), ids: ["index.day", "vol.median", "vol.up"], all: c.ivUp >= LINES.ivAll },
    (g, hit) => g.The + " fell, and options " + priced("more", hit.all) + "."),
  row("pinned", 0.62, ["dealers", "index"], { gamma: 1 }, "The index barely moved with dealers long gamma and the flip well below.",
    (g, c) => { const gamma = g.v("dealers.spyGamma"), gap = g.v("dealers.spyGap"); return c.still && and(gamma, gap) && gamma > 0 && gap >= LINES.gap && { s: over(gap, LINES.gap, 2), ids: ["index.times", "dealers.spyGamma", "dealers.spyGap"] }; },
    (g) => g.The + " barely moved while dealers held long gamma, which damps moves."),
  row("short-gamma", 0.66, ["dealers", "index"], { gamma: -1 }, "SPY moved further than usual with dealers short gamma.",
    (g) => { const gamma = g.v("dealers.spyGamma"), times = g.v("index.spyTimes"), day = g.v("index.spyDay"); return and(gamma, times, day) && gamma < 0 && day !== 0 && times >= LINES.usual && { s: over(times, LINES.usual, 1.5), ids: ["index.spyDay", "index.spyTimes", "dealers.spyGamma"], way: wayOf(day) }; },
    (g, hit) => "SPY " + (hit.way > 0 ? "rose" : "fell") + " further than usual while dealers were short gamma, which adds to moves."),
  row("rotation", 0.62, ["sectors", "index"], { best: 1, worst: -1 }, "Sectors went separate ways while the index made a small move.",
    (g, c) => { const s = g.v("sectors.spread"), hi = g.v("sectors.bestDay"), lo = g.v("sectors.worstDay"); return c.small && and(s, hi, lo) && s >= LINES.spread && hi >= LINES.side && lo <= -LINES.side && (c.up === null || Math.abs(c.up - 0.5) <= 0.5 - LINES.middle) && { s: over(s, LINES.spread, 3), ids: ["index.times", "sectors.bestDay", "sectors.worstDay", "sectors.spread"], still: c.times < LINES.still }; },
    (g, hit) => "Sectors went separate ways while " + g.the + (hit.still ? " barely moved." : " made a small move.")),
  row("one-name", 0.7, ["breadth", "index"], { index: 0 }, "One name carried far more of the day than its weight.",
    (g, c) => { const share = g.v("breadth.leadShare"), f = g.any("breadth.leadShare"), t = g.said("breadth.lead"), cap = f && f.ref; return g.settled && c.stirred && c.sided && and(share, t) && cap > 0 && share >= LINES.name && share >= LINES.nameTimes * cap && { s: over(share, LINES.name, 0.35), ids: ["index.day", "breadth.lead", "breadth.leadShare", "breadth.leadDay"], way: wayOf(c.day) }; },
    (g, hit) => "The " + (hit.way > 0 ? "rise" : "fall") + " leaned on one name, {{breadth.lead}}."),
  row("sector-against", 0.66, ["sectors", "index"], { turn: 0 }, "The sector with much of the premium saw it lean against its stocks.",
    (g, c) => {
      const share = g.v("sectors.turnShare"), move = g.v("sectors.turnDay"), net = g.v("sectors.turnNet"), t = g.said("sectors.turn");
      if (!and(share, move, net, t, c.day) || share < LINES.turnShare || Math.abs(move) < LINES.turnMove) return false;
      const lead = c.stirred && ((move > 0 && c.rose && g.said("sectors.best") === t) || (move < 0 && c.fell && g.said("sectors.worst") === t));
      return { less: lead ? 0 : LINES.aside, s: mean(over(share, LINES.turnShare, 0.3), over(Math.abs(move), LINES.turnMove, 0.03)), ids: ["index.day", "sectors.turn", "sectors.turnDay", "sectors.turnNet", "sectors.turnShare"], lead, way: wayOf(move) };
    },
    (g, hit) => (hit.lead ? "{{sectors.turn}} led the " + (hit.way > 0 ? "rise" : "fall") + ", and its option premium leaned the other way." : "{{sectors.turn}} stocks " + (hit.way > 0 ? "rose" : "fell") + ", and their option premium leaned the other way.")),
  row("quiet", 0.4, ["index", "vol"], {}, "The index, breadth, premium and volatility all stayed near the middle.",
    (g, c) => c.still && and(c.up, c.iv, c.year) && Math.abs(c.up - 0.5) <= 0.1 && Math.abs(c.iv) < LINES.iv && c.year >= LINES.quietLow && c.year <= LINES.quietHigh && { s: 1 - over(c.times, 0, LINES.still), ids: ["index.times", "breadth.up", "vol.median", "tide.year"] },
    (g) => "A quiet day: " + g.the + ", premium and volatility stayed near the middle."),
  row("event-ahead", 0.48, ["calendar", "index"], {}, "A small day in front of a major release.",
    (g, c) => { const wait = g.v("calendar.releaseIn"), what = g.said("calendar.release"); return c.small && and(wait, what) && wait <= LINES.release && { s: 1 - over(c.times, 0, LINES.moved), ids: ["index.times", "calendar.release", "calendar.releaseIn", "calendar.releaseAt"] }; },
    () => "A small day in front of {{calendar.release}}."),
]);

export const THEME_CODES = Object.freeze(THEMES.map((t) => t.code));
export const themeOf = (code) => THEMES.find((t) => t.code === code) || null;

export function heldThemes(dossier, reader = marketReader(dossier)) {
  const c = core(reader), out = [];
  THEMES.forEach((t, i) => {
    const hit = t.test(reader, c);
    if (!hit) return;
    const { s, ids, less = 0, ...rest } = hit;
    out.push({ code: t.code, weight: Math.round(1000 * (t.base - less + 0.24 * clamp(s))) / 1000, ids, said: t.said, kinds: t.kinds, hit: rest, i });
  });
  return out.sort((a, b) => b.weight - a.weight || a.i - b.i).map(({ i, ...t }) => t);
}

export const thesisOf = (theme, reader) => themeOf(theme.code).say(reader, theme.hit || {});

const leaned = (hit) => (hit.way > 0 ? "bullish" : "bearish");
const HEADS = Object.freeze({
  "short-gamma": (g, hit) => "SPY " + (hit.way > 0 ? "rose" : "fell") + " further than usual with dealers short gamma",
  pinned: (g) => g.The + " barely moved with dealers long gamma",
  "broad-rise": (g) => g.The + " rose with most " + g.who,
  "broad-fall": (g) => g.The + " fell with most " + g.who,
  "narrow-rise": (g) => g.The + " rose while most " + g.who + " did not",
  "narrow-fall": (g) => g.The + " fell while most " + g.who + " rose",
  "half-rise": (g) => g.The + " rose while only about half of " + g.who + " did",
  "half-fall": (g) => g.The + " fell while only about half of " + g.who + " did",
  "rise-unpaid": (g, hit) => g.The + (hit.low ? " rose while option premium hardly followed" : " rose while option premium leaned the other way"),
  "fall-bought": (g) => g.The + " fell while option premium leaned bullish",
  "premium-with": (g, hit) => g.The + (hit.way > 0 ? " rose" : " fell") + " and option premium pressed the same way",
  "premium-alone": (g, hit) => "Option premium leaned " + leaned(hit) + " while " + g.the + " barely moved",
});
const TAILS = Object.freeze({
  "broad-rise": (hit, g) => "and most " + g.who + " rose with it", "broad-fall": (hit, g) => "and most " + g.who + " fell with it", "narrow-rise": (hit, g) => "though most " + g.who + " did not", "narrow-fall": (hit, g) => "though most " + g.who + " rose", "half-rise": (hit, g) => "though only about half of " + g.who + " rose", "half-fall": (hit, g) => "though only about half of " + g.who + " fell",
  "rise-unpaid": (hit, g, on) => on + (hit.low ? " option premium hardly followed" : " option premium leaned the other way"), "fall-bought": (hit, g, on) => on + " option premium leaned bullish", "premium-with": () => "and option premium went with the move", "premium-alone": (hit) => "though option premium leaned " + leaned(hit),
  "vol-with-rise": () => "and options priced more movement, not less", "calm-fall": () => "and options priced less movement, not more", relief: (hit) => "and options " + priced("less", hit.all), stress: (hit) => "and options " + priced("more", hit.all), "vol-alone": () => "though options priced more movement",
});
const LEAD = Object.freeze(Object.keys(HEADS));
const DOUBTED = /^(?:narrow|half)-/;

export function duetOf(held, reader) {
  const [first, ...rest] = held;
  if (!first) return null;
  for (const second of rest) {
    const pair = [first, second].sort((a, b) => (LEAD.indexOf(a.code) + 1 || 99) - (LEAD.indexOf(b.code) + 1 || 99)), [head, tail] = pair;
    if (!HEADS[head.code] || !TAILS[tail.code]) continue;
    if (head.code === "short-gamma" && reader.v("index.day") !== null && wayOf(reader.v("index.day")) !== head.hit.way) continue;
    return { raw: HEADS[head.code](reader, head.hit || {}) + ", " + TAILS[tail.code](tail.hit || {}, reader, DOUBTED.test(head.code) ? "and" : "but") + ".", also: second };
  }
  return null;
}

const clash = (code, base, kinds, against, test, say) => Object.freeze({ code, base, kinds: Object.freeze(kinds), against: Object.freeze(against), test, say });
const only = (...codes) => Object.freeze({ only: Object.freeze(codes) });
const even = (against, ...codes) => Object.freeze({ not: Object.freeze(against), even: Object.freeze(codes) });
const fits = (t, code, own) => {
  const a = t.against;
  if (a.only) return a.only.includes(code);
  return (a.even || []).includes(code) || (!(a.not || a).includes(code) && !own.has(t.kinds[0]));
};

export const TENSIONS = Object.freeze([
  clash("premium-against", 0.7, ["tide", "index"], ["rise-unpaid", "fall-bought", "premium-alone", "premium-with", "premium-ran"],
    (g, c) => c.stirred && and(c.net, c.year, c.day) && c.day !== 0 && wayOf(c.net) === -wayOf(c.day) && (c.day > 0 ? c.year <= 0.5 : c.year >= 0.5) && { s: over(Math.abs(c.year - 0.5), 0, 0.5), ids: ["tide.net", "tide.agree"] },
    (g) => "Net option premium " + g.at + " {{tide.net}}, against the index."),
  clash("breadth-against", 0.72, ["breadth", "index"], ["narrow-rise", "narrow-fall", "broad-rise", "broad-fall", "one-name"],
    (g, c) => c.stirred && and(c.up, c.down) && (c.rose ? c.up <= LINES.narrow : c.fell && c.up >= LINES.most) && { s: over(Math.abs(c.up - 0.5), 0, 0.3), ids: ["breadth.up"], rose: c.rose },
    (g, hit) => (hit.rose ? "Only {{breadth.up}} of " + g.who + " rose with it." : "Even so, {{breadth.up}} of " + g.who + " rose.")),
  clash("vol-against", 0.68, ["vol", "index"], ["vol-with-rise", "calm-fall", "vol-alone", "relief", "stress", "quiet"],
    (g, c) => c.stirred && and(c.iv, c.day) && Math.abs(c.iv) >= LINES.iv && wayOf(c.iv) === wayOf(c.day) && c.day !== 0 && { s: over(Math.abs(c.iv), LINES.iv, 1.5), ids: ["vol.median"], way: wayOf(c.iv) },
    (g, hit) => "Implied volatility " + (hit.way > 0 ? "rose" : "fell") + " with the index, a median change of {{vol.median}}."),
  clash("vol-stirs", 0.66, ["vol", "index"], ["vol-alone", "quiet", "vol-with-rise", "calm-fall", "relief", "stress"],
    (g, c) => c.still && and(c.iv, c.ivUp) && c.iv >= LINES.iv && c.ivUp >= LINES.ivMost && { s: over(c.iv, LINES.iv, 1.5), ids: ["vol.median", "vol.up"] },
    (g) => "Implied volatility still rose at {{vol.up}} of " + g.who + "."),
  clash("five-names", 0.6, ["breadth", "index"], even(["one-name", "narrow-rise", "narrow-fall"], "broad-rise", "broad-fall", "plain-rise", "plain-fall"),
    (g, c) => { const five = g.v("breadth.five"), f = g.any("breadth.five"), cap = f && f.ref; return c.stirred && c.sided && and(five, c.day) && cap > 0 && five >= LINES.five && five >= LINES.fiveTimes * cap && { s: over(five / cap, LINES.fiveTimes, 1.5), ids: ["breadth.five", "breadth.fiveCap"], way: wayOf(c.day) }; },
    (g, hit) => "Five names still made {{breadth.five}} of the gross " + (hit.way > 0 ? "gain" : "loss") + " on {{breadth.fiveCap}} of the value."),
  clash("sector-turn", 0.58, ["sectors", "tide"], ["sector-against"],
    (g) => { const share = g.v("sectors.turnShare"), move = g.v("sectors.turnDay"), t = g.said("sectors.turn"); return and(share, move, t) && share >= LINES.turnSmall && Math.abs(move) >= LINES.side && { s: over(share, LINES.turnSmall, 0.3), ids: ["sectors.turn", "sectors.turnNet", "sectors.turnDay"], way: wayOf(move) }; },
    (g, hit) => "{{sectors.turn}} stocks " + (hit.way > 0 ? "rose" : "fell") + " {{sectors.turnDay}}, and their net premium " + g.at + " {{sectors.turnNet}}."),
  clash("side-held", 0.5, ["sectors", "index"], ["rotation", "sector-against", "half-rise", "half-fall", "narrow-rise", "narrow-fall", "one-name"],
    (g, c) => { const day = c.moved && c.day !== 0 ? g.v(c.fell ? "sectors.bestDay" : "sectors.worstDay") : null; return day !== null && wayOf(day) === -wayOf(c.day) && Math.abs(day) >= LINES.side && { s: over(Math.abs(day), LINES.side, 0.03), ids: c.fell ? ["sectors.best", "sectors.bestDay"] : ["sectors.worst", "sectors.worstDay"], fell: c.fell }; },
    (g, hit) => (hit.fell ? "{{sectors.best}} still rose {{sectors.bestDay}}." : "{{sectors.worst}} still fell {{sectors.worstDay}}.")),
  clash("small-apart", 0.55, ["index", "breadth"], [],
    (g, c) => { const gap = g.v("index.sizeGap"), times = g.v("index.sizeTimes"); return and(gap, times, c.day) && times >= LINES.size && c.day !== 0 && wayOf(gap) === -wayOf(c.day) && c.rose && { s: over(times, LINES.size, 1.5), ids: ["index.sizeGap", "index.sizeTimes"] }; },
    (g) => "Small companies " + g.end + " {{index.sizeGap}} behind large ones."),
  clash("premium-leans", 0.62, ["tide", "index"], only("rotation", "pinned", "vol-alone", "event-ahead"),
    (g, c) => and(c.net, c.year) && ((c.net > 0 && c.year >= LINES.side75) || (c.net < 0 && c.year <= LINES.side25)) && { s: over(Math.abs(c.year - 0.5), 0.25, 0.25), ids: ["tide.net", "tide.year"], way: wayOf(c.net) },
    (g, hit) => "Net option premium still leaned " + (hit.way > 0 ? "bullish" : "bearish") + " at {{tide.net}}, the {{tide.year}} of its year."),
  clash("premium-whole", 0.6, ["tide", "index"], only("sector-against"),
    (g, c) => c.stirred && and(c.net, c.year, c.day) && wayOf(c.net) !== 0 && wayOf(c.net) === wayOf(c.day) && (c.day > 0 ? c.year >= 0.5 : c.year <= 0.5) && { s: over(Math.abs(c.year - 0.5), 0, 0.5), ids: ["tide.net", "tide.year"] },
    () => "The whole market's net premium still went with the index, at {{tide.net}}."),
  clash("fund-against", 0.66, ["funds", "index"], ["pinned", "quiet", "event-ahead"],
    (g, c) => { const r = c.stirred && c.day !== null && c.day !== 0 ? fundMoved(g, LINES.fund) : null; return r !== null && wayOf(r.sum) === -wayOf(c.day) && { s: over(Math.abs(r.z), LINES.fund, 2), ids: ["funds." + r.k + "Sum", "funds." + r.k + "Place"], fund: r }; },
    (g, hit) => fundSaid(hit.fund)),
  clash("month-louder", 0.5, ["vol", "index"], only("pinned", "quiet", "relief", "calm-fall", "event-ahead"),
    (g) => { const gap = g.v("vol.premium"); return gap !== null && gap <= -LINES.realised && g.has("vol.spy", "vol.past") && { s: over(-gap, LINES.realised, 12), ids: ["vol.spy", "vol.past"] }; },
    () => "SPY's options price {{vol.spy}} volatility after a month that realised {{vol.past}}."),
  clash("tide-turned", 0.52, ["tide", "index"], ["premium-alone", "premium-ran"],
    (g, c) => { const at = g.v("tide.range"), low = g.v("tide.low"), high = g.v("tide.high"), times = g.v("tide.runTimes"); return g.settled && and(at, low, high, times, c.day) && times >= LINES.ranFar && ((c.day > 0 && at <= LINES.sessionEdge) || (c.day < 0 && at >= 1 - LINES.sessionEdge)) && { s: 0.5, ids: c.day > 0 ? ["tide.low", "tide.lowAt"] : ["tide.high", "tide.highAt"], rose: c.day > 0 }; },
    (g, hit) => (hit.rose ? "Net premium still ended near its session low, {{tide.low}} at {{tide.lowAt}}." : "Net premium still ended near its session high, {{tide.high}} at {{tide.highAt}}.")),
  clash("gamma-loud", 0.56, ["dealers", "index"], ["short-gamma", "pinned"],
    (g, c) => { const gamma = g.v("dealers.spyGamma"); return c.still && gamma !== null && gamma < 0 && { s: 0.5, ids: ["dealers.spyGamma"] }; },
    () => "Dealers were short gamma, which adds to moves, and the index still barely moved."),
]);

export function heldTensions(dossier, code, reader = marketReader(dossier), also = null) {
  const c = core(reader), out = [], kindsOf = (x) => new Set(list(themeOf(x)?.kinds).filter((k) => k !== "index")), own = kindsOf(code), other = also ? kindsOf(also) : null;
  TENSIONS.forEach((t, i) => {
    if (!fits(t, code, own) || (also && (t.against.only ? other.has(t.kinds[0]) : !fits(t, also, other)))) return;
    const hit = t.test(reader, c);
    if (!hit) return;
    const { s, ids, ...rest } = hit;
    out.push({ code: t.code, weight: Math.round(1000 * (t.base + 0.24 * clamp(s))) / 1000, ids, kinds: t.kinds, raw: t.say(reader, rest), i });
  });
  return out.sort((a, b) => b.weight - a.weight || a.i - b.i).map(({ i, ...t }) => t);
}
