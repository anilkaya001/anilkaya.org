import { FORECAST_ALT, MODAL_ALT, guardText } from "./flows-ask.js";
import { FALL_COMPONENTS, FALL_LIMITS, FALL_PEERS, FALL_RULE, fdaCodeOk, fdaWindowOk, realDay } from "./flows-fall.js";
import { compactDp, fixedHalfUp, formatScaled } from "./flows-display-round.js";
import { repeatDays, repeatJoin, repeatKept } from "./flows-fall-repeat.js";

export const FALL_NOTE = Object.freeze({
  v: 1,
  at: FALL_RULE.strongAt,
  again: 2,
  perCluster: 2,
  dayMax: 60,
  sent: 30,
  share: 0.4,
  timeoutMs: 25000,
  maxTokens: 260,
  temperature: 0.2,
  rawMax: 640,
  sentenceMax: 260,
  sentencesMax: 3,
  slotsMin: 2,
  textMax: 900,
});

export const FALL_NOTE_SWITCH = "FLOWS_FALL_NOTE";

export const noteMode = (env) => {
  const v = String((env && env[FALL_NOTE_SWITCH]) ?? "").trim().toLowerCase();
  return v === "model" ? "model" : v === "off" ? "off" : "rule";
};

export const FALL_NOTE_SLOTS = Object.freeze({
  ticker: "the name",
  right: "the right bought, call or put",
  expiry: "the expiry date",
  days: "days from the session to expiry",
  prints: "how many flagged prints the cluster holds",
  contracts: "contracts in those prints",
  premium: "premium paid in those prints",
  strikes: "how many strikes the prints used",
  strikeLow: "the lowest strike among the prints shown",
  strikeHigh: "the highest strike among the prints shown",
  first: "time of the first print",
  last: "time of the last print",
  span: "time from the first print to the last",
  score: "the cluster's score out of 100",
  topScore: "the best single print's score out of 100",
  sweeps: "prints that swept several exchanges",
  strongPrints: "prints that scored as strong on their own",
  size: "contracts in the best print",
  price: "price paid per contract in the best print",
  sizeOi: "the best print's size over the contract's open interest",
  volOi: "the contract's volume over its open interest",
  away: "how far the best print's strike sits out of the money",
  lever: "the best print's leverage: its percent move per percent move of the stock",
  delta: "the best print's delta",
  iv: "the best print's implied volatility",
  spot: "the stock price at the best print",
  strike: "the best print's strike",
  reach: "the cluster's premium against the company's market value",
  mcap: "the company's market value",
  newsBefore: "headlines in the two hours before the first print",
  newsAfter: "time from the first print to the first headline after it",
  stretch: "how far the best print's strike sits from the stock price, in the name's typical move over the sessions left to expiry (its typical daily move of the past year times the root of those sessions)",
  ivGap: "the volatility the best print was priced at against the name's own at the last close, with its words; write it as: priced at {{ivGap}}",
  ivPct: "where the name's implied volatility at the last close stood within its past year, with its words",
  otherExpiries: "how many other expiries of the same name and right scored at the flag line so far, with its noun",
  peers: "how many of the names that move most with this one beyond the market have the same right at the flag line so far, with its verb and the right",
  keptStrong: "in how many of the sessions the Waterfall kept before this one the same name and right had a strong cluster, with its words",
  keptDays: "the dates of those kept sessions, newest first",
});

export const FALL_NOTE_LEADS = Object.freeze({
  open: "opening size (the print's size over open interest)",
  lever: "leverage (the option's percent move per percent move of the stock)",
  urge: "urgency (paying the ask, or sweeping several exchanges)",
  reach: "reach (premium against the company's market value)",
  crowd: "crowding (the day's volume over open interest)",
});

const MON = Object.freeze(["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"]);
const TRT_MS = 3 * 60 * 60 * 1000;
const finite = (v) => typeof v === "number" && Number.isFinite(v);
const grouped = (n) => String(n).replace(/\B(?=(\d{3})+$)/g, ",");
const whole = (n) => (finite(n) && n >= 0 ? grouped(Math.round(n)) : null);
const money = (dollars) => (finite(dollars) && dollars > 0 ? formatScaled(dollars, compactDp, "$") : null);
const trim = (s) => s.replace(/\.?0+$/, "");
const price = (v) => (finite(v) && v > 0 ? "$" + fixedHalfUp(v, 2) : null);
const strikeOf = (v) => (finite(v) && v > 0 ? "$" + trim(fixedHalfUp(v, 2)) : null);
const times = (v) => (finite(v) && v > 0 ? (v < 10 ? fixedHalfUp(v, 1) : grouped(fixedHalfUp(v, 0))) + "×" : null);
const percent = (fraction, dp = 1) => (finite(fraction) && fraction >= 0 ? fixedHalfUp(fraction * 100, dp) + "%" : null);
const clockOf = (ms) => (finite(ms) ? new Date(ms + TRT_MS).toISOString().slice(11, 16) + " TRT" : null);
const ordinal = (n) => {
  const t = n % 100;
  return n + (t >= 11 && t <= 13 ? "th" : n % 10 === 1 ? "st" : n % 10 === 2 ? "nd" : n % 10 === 3 ? "rd" : "th");
};

export function stretchText(z) {
  if (!finite(z) || z < 0) return null;
  const v = fixedHalfUp(z, 1);
  return v === "0.0" ? null : v + " typical moves";
}

export function ivGapText(gap) {
  if (!finite(gap)) return null;
  const v = fixedHalfUp(Math.abs(gap), 1);
  if (v === "0.0") return null;
  return "a volatility " + v + (v === "1.0" ? " point " : " points ") + (gap > 0 ? "above" : "below") + " the name's 30-day implied volatility at the last close";
}

export function ivPctText(p) {
  if (!finite(p) || p < 0 || p > 100) return null;
  return "the " + ordinal(Math.round(p)) + " percentile of its past year";
}

export function expiryText(e, session) {
  if (!realDay(e)) return null;
  const [y, m, d] = e.split("-").map(Number);
  const same = realDay(session) && Number(session.slice(0, 4)) === y;
  return MON[m - 1] + " " + d + (same ? "" : ", " + y);
}

export function spanText(ms) {
  if (!finite(ms) || ms < 60000) return null;
  const m = Math.round(ms / 60000);
  if (m < 60) return m + (m === 1 ? " minute" : " minutes");
  const h = Math.floor(m / 60);
  const r = m % 60;
  return h + (h === 1 ? " hour" : " hours") + (r ? " " + r + (r === 1 ? " minute" : " minutes") : "");
}

const daysText = (d) => (Number.isSafeInteger(d) && d >= 0 ? d + (d === 1 ? " day" : " days") : null);
const countOf = (n) => (Number.isSafeInteger(n) && n > 0 ? grouped(n) : null);

export function topRow(rows) {
  let best = null;
  for (const r of Array.isArray(rows) ? rows : []) {
    if (!r || !finite(r.s)) continue;
    if (!best || r.s > best.s || (r.s === best.s && (r.pc || 0) > (best.pc || 0)) || (r.s === best.s && (r.pc || 0) === (best.pc || 0) && String(r.id) < String(best.id))) best = r;
  }
  return best;
}

export function leadsOf(row, rule = FALL_RULE) {
  const c = row && Array.isArray(row.c) ? row.c : [];
  return FALL_COMPONENTS
    .map((key, i) => ({ key, points: finite(c[i]) ? rule.weights[key] * c[i] : null }))
    .filter((x) => x.points !== null && x.points > 0)
    .sort((a, b) => b.points - a.points || FALL_COMPONENTS.indexOf(a.key) - FALL_COMPONENTS.indexOf(b.key))
    .map((x) => x.key);
}

export function repeatOk(rep, session) {
  if (!rep || typeof rep !== "object" || !realDay(session) || !Array.isArray(rep.days)) return null;
  const { n, of, cut, days } = rep;
  if (!Number.isSafeInteger(n) || !Number.isSafeInteger(of) || !Number.isSafeInteger(cut) || n < 1 || of < n || cut < 0 || cut > of || days.length !== n) return null;
  for (let i = 0; i < days.length; i++) if (!realDay(days[i]) || !(days[i] < session) || (i > 0 && !(days[i] < days[i - 1]))) return null;
  return { n, of, cut, days: days.slice() };
}

export function noteFacts(cluster, rows, { ctx = null, session = null, again = false, repeat = null } = {}) {
  if (!cluster || typeof cluster.ck !== "string" || typeof cluster.t !== "string") return null;
  const mine = (Array.isArray(rows) ? rows : []).filter((r) => r && r.ck === cluster.ck);
  const top = topRow(mine);
  const ks = mine.map((r) => r.k).filter((k) => finite(k) && k > 0);
  const u = ctx && ctx.names instanceof Map ? ctx.names.get(cluster.t) : null;
  const mc = u && finite(u.mc) && u.mc > 0 ? u.mc : null;
  const premium = finite(cluster.pc) && cluster.pc > 0 ? cluster.pc / 100 : null;
  const share = premium !== null && mc !== null ? premium / mc : null;
  const na = cluster.na && finite(cluster.na.ts) && finite(cluster.first) ? cluster.na : null;
  const fd = fdaCodeOk(cluster.fd) ? cluster.fd : top && fdaCodeOk(top.fd) ? top.fd : null;
  const floor = cluster.oxf === 1;
  const plural = cluster.r === "c" ? "calls" : cluster.r === "p" ? "puts" : null;
  const ox = Number.isSafeInteger(cluster.ox) && cluster.ox > 0 ? cluster.ox : null;
  const pk = Number.isSafeInteger(cluster.pk) && cluster.pk >= 2 && cluster.pk <= FALL_PEERS.max ? cluster.pk : null;
  const pf = pk !== null && Number.isSafeInteger(cluster.pf) && cluster.pf >= 0 && cluster.pf <= pk ? cluster.pf : null;
  const peers = pf === null || !plural ? null : pf > 0 ? (floor ? "at least " : "") + pf + " of its " + pk + (pf === 1 ? " has " : " have ") + plural : floor ? null : "none of its " + pk + " has " + plural;
  const kept = plural ? repeatOk(repeat, session) : null;
  const slots = {
    ticker: cluster.t,
    right: cluster.r === "c" ? "call" : cluster.r === "p" ? "put" : null,
    expiry: expiryText(cluster.e, session),
    days: top ? daysText(top.d) : null,
    prints: countOf(cluster.n),
    contracts: countOf(cluster.ct),
    premium: money(premium),
    strikes: countOf(cluster.ks),
    strikeLow: ks.length > 1 && Math.min(...ks) !== Math.max(...ks) ? strikeOf(Math.min(...ks)) : null,
    strikeHigh: ks.length > 1 && Math.min(...ks) !== Math.max(...ks) ? strikeOf(Math.max(...ks)) : null,
    first: clockOf(cluster.first),
    last: finite(cluster.last) && cluster.last > cluster.first ? clockOf(cluster.last) : null,
    span: finite(cluster.last) && finite(cluster.first) ? spanText(cluster.last - cluster.first) : null,
    score: Number.isSafeInteger(cluster.s) ? String(cluster.s) : null,
    topScore: Number.isSafeInteger(cluster.top) ? String(cluster.top) : null,
    sweeps: countOf(cluster.sw),
    strongPrints: countOf(cluster.strong),
    size: top ? countOf(top.sz) : null,
    price: top ? price(top.px) : null,
    sizeOi: top && finite(top.sz) && finite(top.oi) && top.oi > 0 ? times(top.sz / top.oi) : null,
    volOi: top && finite(top.vol) && finite(top.oi) && top.oi > 0 ? times(top.vol / top.oi) : null,
    away: top && finite(top.k) && finite(top.sp) && top.sp > 0 ? percent(Math.abs(top.k - top.sp) / top.sp) : null,
    lever: top ? times(top.om) : null,
    delta: top && finite(top.dl) ? fixedHalfUp(Math.abs(top.dl), 2) : null,
    iv: top && finite(top.iv) && top.iv > 0 ? percent(top.iv, 0) : null,
    spot: top ? price(top.sp) : null,
    strike: top ? strikeOf(top.k) : null,
    reach: share !== null ? (share * 1e4 >= 0.01 ? fixedHalfUp(share * 1e4, 2) + " bp" : "<0.01 bp") : null,
    mcap: money(mc),
    newsBefore: countOf(cluster.nb),
    newsAfter: na ? spanText(Math.max(0, na.ts - cluster.first)) || "under a minute" : null,
    stretch: top ? stretchText(top.z) : null,
    ivGap: top ? ivGapText(top.ivg) : null,
    ivPct: top && finite(top.ivg) ? ivPctText(cluster.ivp) : null,
    otherExpiries: ox !== null && plural ? (floor ? "at least " : "") + ox + (ox === 1 ? " other expiry" : " other expiries") : null,
    peers,
    keptStrong: kept ? repeatKept(kept) : null,
    keptDays: kept ? repeatDays(kept) : null,
  };
  for (const k of Object.keys(slots)) if (slots[k] === null || slots[k] === undefined) delete slots[k];
  return {
    v: FALL_NOTE.v,
    ck: cluster.ck,
    t: cluster.t,
    r: cluster.r,
    e: cluster.e,
    session: realDay(session) ? session : null,
    s: Number.isSafeInteger(cluster.s) ? cluster.s : null,
    pc: finite(cluster.pc) ? cluster.pc : 0,
    n: Number.isSafeInteger(cluster.n) ? cluster.n : 0,
    leads: top ? leadsOf(top) : [],
    ratios: {
      sizeOi: top && finite(top.sz) && finite(top.oi) && top.oi > 0 ? top.sz / top.oi : null,
      volOi: top && finite(top.vol) && finite(top.oi) && top.oi > 0 ? top.vol / top.oi : null,
    },
    again: again === true,
    report: top ? (top.rk ? "clear" : "unknown") : "unknown",
    fda: fd === 1 ? "within" : fd === 2 ? "overlap" : fd === 0 ? "clear" : "unknown",
    news: { before: Number.isSafeInteger(cluster.nb) ? cluster.nb : null, after: na !== null ? true : cluster.nau === 1 ? null : false },
    breadth: Object.hasOwn(slots, "otherExpiries") || Object.hasOwn(slots, "peers"),
    repeat: kept && Object.hasOwn(slots, "keptStrong") && Object.hasOwn(slots, "keptDays") ? { n: kept.n, of: kept.of, cut: kept.cut } : null,
    shown: mine.length,
    slots: Object.freeze(slots),
  };
}

export const FDA_SAID = Object.freeze({
  within: "The FDA calendar dates a drug catalyst for this name within this expiry's life; one more sentence may say so, and it may name the FDA.",
  overlap: "The FDA calendar's window for a drug catalyst for this name overlaps this expiry's life, so the catalyst may fall before or after the expiry; one more sentence may say so, naming the FDA and calling it the calendar's window.",
});

export const fdaNamed = (facts) => !!facts && (facts.fda === "within" || facts.fda === "overlap");

export function noteLimits(facts) {
  const extra = (fdaNamed(facts) ? 1 : 0) + (facts && facts.breadth ? 1 : 0) + (facts && facts.repeat ? 1 : 0);
  return { sentences: FALL_NOTE.sentencesMax + extra, raw: FALL_NOTE.rawMax + extra * FALL_NOTE.sentenceMax };
}

export const FDA_RULE_SAID = Object.freeze({
  within: "The FDA calendar dates a drug catalyst for {{ticker}} within this expiry's life.",
  overlap: "The FDA calendar's window for a drug catalyst for {{ticker}} overlaps this expiry's life.",
});

const REPORT_SAID = Object.freeze({
  clear: "No earnings report is dated before this expiry in the nightly universe.",
  unknown: "The nightly universe carries no report date for this name, so a report before expiry is not ruled out.",
});

export const BREADTH_SAID = (s) => "One more sentence may set the cluster beside "
  + [s.otherExpiries ? "the other expiries of the same name and right at the flag line, with the otherExpiries slot" : null, s.peers ? "the names that move most with this one beyond the market, with the peers slot" : null].filter(Boolean).join(", and ")
  + ", naming none of those names.";

export const REPEAT_SAID = (rep) => "The same name and right had a strong cluster in " + (rep.of === 1 ? "the one session" : "some of the sessions")
  + " the Waterfall kept before this one; one more sentence may say so with the keptStrong and keptDays slots, as in: {{ticker}} {{right}}s were also strong in {{keptStrong}}"
  + repeatJoin(rep) + "{{keptDays}}. It says when the prints came, never who placed them.";

export const repeatSentence = (facts) => (facts && facts.repeat && facts.slots.right ? "{{ticker}} {{right}}s were also strong in {{keptStrong}}" + repeatJoin(facts.repeat) + "{{keptDays}}." : null);

export function breadthSentence(s) {
  const others = s.otherExpiries && s.right ? "{{otherExpiries}} of {{ticker}} {{right}}s also scored at the flag line so far" : null;
  const peers = s.peers ? "of the names that move most with {{ticker}} beyond the market, {{peers}} at the flag line" + (others ? "" : " so far") : null;
  if (others && peers) return others + "; " + peers + ".";
  if (others) return others + ".";
  if (peers) return "O" + peers.slice(1) + ".";
  return null;
}

export const NOTE_SYSTEM = [
  "You write the Neuron's note on one cluster of option prints for a live page. A stated rule flagged the cluster.",
  "Write two sentences in plain English, three at most.",
  "Write a slot such as {{premium}} wherever a figure goes, using only the slots listed. Never type a digit or a number word.",
  "First sentence: what was bought and how, using the right, the name, the expiry, the premium, the prints, the strikes and the time.",
  "Second sentence: what the rule weighed most, then what the prints alone cannot show, such as whether the buyer holds the stock or is closing other positions.",
  "When the stretch, ivGap or ivPct slots are listed, a third sentence sets the best print against the name's own past with them, and says nothing more. The ivGap and ivPct slots carry their own words: write priced at {{ivGap}}, and stood at {{ivPct}}.",
  "Describe the shape of the prints only. Never say who traded, why they traded, or what the price will do.",
  "Never use the words insider, informed, smart money, whale, accumulation, the same buyer, will, would, could, might, likely, expect, suggest, indicate, signal, imply, prove, confirm, buy, sell, you or we.",
  "No markup, no list, no quotation marks, no heading, and no other company or ticker. Answer with the note alone.",
].join("\n");

export function notePrompt(facts) {
  const lines = ["Slots (slot, value, meaning):"];
  for (const [k, v] of Object.entries(facts.slots)) lines.push("{{" + k + "}}: " + v + ", " + FALL_NOTE_SLOTS[k]);
  const leads = facts.leads.map((k) => FALL_NOTE_LEADS[k]);
  lines.push("");
  lines.push(leads.length ? "The best print's score rests most on " + leads.slice(0, 2).join(", then ") + "." : "The best print's parts are not available.");
  lines.push("Every print in the cluster was bought on the ask side, out of the money, and exceeded the contract's open interest in the day's volume.");
  lines.push(REPORT_SAID[facts.report]);
  if (Object.hasOwn(FDA_SAID, facts.fda)) lines.push(FDA_SAID[facts.fda]);
  if (facts.news.before === 0) lines.push("No headline came in the two hours before the first print.");
  if (facts.news.after === false) lines.push("No headline on this name has come since the first print.");
  if (facts.again) lines.push("This is the second note on this cluster: its premium has at least doubled since the first note.");
  if (facts.shown < facts.n) lines.push("The page holds the details of some of the prints only; the counts and the premium cover all of them.");
  if (facts.slots.stretch || facts.slots.ivGap) lines.push("The name's own past comes from the nightly universe: its typical daily move over the past year and its implied volatility at the last close.");
  if (facts.breadth) lines.push(BREADTH_SAID(facts.slots));
  if (facts.repeat) lines.push(REPEAT_SAID(facts.repeat));
  return { system: NOTE_SYSTEM, user: lines.join("\n") };
}

export const SLOT_RE = /\{\{\s*([A-Za-z0-9]+)\s*\}\}/g;
export const DIGIT = /[0-9]/;
const NUMBER_WORDS = "one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|thirteen|fourteen|fifteen|sixteen|seventeen|eighteen|nineteen|twenty|thirty|forty|fifty|sixty|seventy|eighty|ninety|hundreds?|thousands?|millions?|billions?|trillions?|dozens?|twice|thrice|double|doubled|triple|tripled|half|halves|single|percent|percentage";
const WHO = "insiders?|insider trading|informed|smart money|whales?|someone|somebody|anyone|they know|knows|knew|leak(?:s|ed)?|tip(?:s|ped)? off|illegal|unlawful|manipulat\\w*|front[- ]?run\\w*|privileged|non-?public|advance knowledge|foreknowledge|ahead of (?:the )?(?:news|headlines?|announcements?|reports?|earnings|deals?|mergers?|takeovers?|acquisitions?|approvals?)|bet(?:s|ting)?|wager\\w*|conviction|intent\\w*|motive\\w*|on purpose|deliberate\\w*|accumulat\\w*|same (?:buyers?|traders?|accounts?|part(?:y|ies)|desks?|funds?|hands?)|build(?:s|ing|t)? (?:up )?(?:a |an |the |its )?(?:positions?|stakes?)|(?:position|stake)[- ]building|repeat(?:ed)? buy(?:ers?|ing)|returning buyers?";
const ADVICE = "buy|sell|consider\\w*|recommend\\w*|opportunit\\w*|attractive|cheap|expensive|bargain|undervalued|overvalued";
const INFER = "suggest\\w*|indicat\\w*|signal\\w*|impl(?:y|ies)|implied(?!\\s+(?:volatility|vol|move)\\b)|prov(?:e|es|ed|en)|proof|confirm\\w*|certain\\w*|definite\\w*|clear(?:ly)?|obvious\\w*|undoubtedly|guarantee\\w*|evidence|means that|shows that";
const PERSON = "you|your|yours|we|our|ours|us|i";
export const LEXICON = [
  ["forecast", new RegExp("\\b(?:" + FORECAST_ALT + ")\\b", "i")],
  ["modal", new RegExp("\\b(?:" + MODAL_ALT + ")\\b", "i")],
  ["number-word", new RegExp("\\b(?:" + NUMBER_WORDS + ")\\b", "i")],
  ["who", new RegExp("\\b(?:" + WHO + ")\\b", "i")],
  ["advice", new RegExp("\\b(?:" + ADVICE + ")\\b", "i")],
  ["inference", new RegExp("\\b(?:" + INFER + ")\\b", "i")],
  ["person", new RegExp("\\b(?:" + PERSON + ")\\b", "i")],
];
export const MARKUP = /[<>[\]{}*_#`|~^\\@$%×"“”]|https?:|www\./i;

const escapeRe = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

export function slotTyped(raw, value, slot, { min = 1 } = {}) {
  if (typeof raw !== "string" || typeof value !== "string" || value.length < min) return raw;
  return raw.replace(new RegExp("(?<![A-Za-z0-9.{-])" + escapeRe(value) + "(?![A-Za-z0-9}-]|\\.[A-Za-z0-9])", "g"), "{{" + slot + "}}");
}

export const slotKnown = (raw, facts) => {
  const s = (facts && facts.slots) || {};
  return slotTyped(slotTyped(raw, s.ticker, "ticker", { min: 2 }), s.expiry, "expiry", { min: 5 });
};
export const CHAT = /<\|[^|]*\|>|\[\/?(?:INST|SYS)\]|^(?:assistant|system|user)\s*:/im;

export function splitSentences(text) {
  const out = [];
  let rest = text.trim();
  while (rest) {
    const m = /^([\s\S]*?[.!?])(?=\s+(?:[A-Z]|\{\{)|\s*$)/.exec(rest);
    if (!m) { out.push(rest); break; }
    out.push(m[1].trim());
    rest = rest.slice(m[1].length).trim();
  }
  return out.filter(Boolean);
}

export function parseNote(text) {
  if (typeof text !== "string") return null;
  let s = text.replace(/\r/g, "").trim();
  const fence = /^```[a-z]*\s*([\s\S]*?)\s*```$/i.exec(s);
  if (fence) s = fence[1].trim();
  s = guardText(s).trim();
  if (!s) return null;
  if (/^\{\s*"/.test(s)) {
    try {
      const o = JSON.parse(s);
      s = o && typeof o.note === "string" ? o.note.trim() : "";
    } catch { return null; }
  }
  s = s.replace(/^(?:note|neuron|the note)\s*:\s*/i, "").trim();
  if (/^["'“].*["'”]$/s.test(s)) s = s.slice(1, -1).trim();
  if (/\n\s*[-*•]\s/.test("\n" + s)) return null;
  s = s.replace(/\s*\n+\s*/g, " ").replace(/\s{2,}/g, " ").trim();
  return s ? s : null;
}

export function vetSentence(sentence, facts) {
  const used = [];
  for (const m of sentence.matchAll(SLOT_RE)) {
    const name = m[1];
    if (!Object.prototype.hasOwnProperty.call(FALL_NOTE_SLOTS, name)) return { ok: false, why: "unknown-slot", culprit: name };
    if (!Object.prototype.hasOwnProperty.call(facts.slots, name)) return { ok: false, why: "empty-slot", culprit: name };
    used.push(name);
  }
  if (sentence.length > FALL_NOTE.sentenceMax) return { ok: false, why: "long", culprit: sentence.slice(0, 40) };
  const bare = guardText(sentence.replace(SLOT_RE, " ")).replace(/\s+/g, " ").trim();
  if (DIGIT.test(bare)) return { ok: false, why: "digit", culprit: (/\S*[0-9]\S*/.exec(bare) || [""])[0] };
  if (MARKUP.test(bare)) return { ok: false, why: "markup", culprit: (MARKUP.exec(bare) || [""])[0] };
  for (const [why, re] of LEXICON) {
    const m = re.exec(bare);
    if (m) return { ok: false, why, culprit: m[0] };
  }
  const named = fdaNamed(facts);
  if (named && facts.fda === "overlap" && /\bFDA\b/.test(bare) && !/\bwindow\b/i.test(bare)) return { ok: false, why: "fda-window", culprit: "FDA" };
  const words = bare.match(/[A-Za-z][A-Za-z'’-]*/g) || [];
  const startsBare = !/^\s*\{\{/.test(sentence);
  for (let i = 0; i < words.length; i++) {
    const w = words[i];
    if (w === facts.t || w === "TRT" || w === "Neuron" || (w === "FDA" && named)) continue;
    if (/^[A-Z]{2,}$/.test(w)) return { ok: false, why: "entity", culprit: w };
    if (/^[A-Z]/.test(w) && !(i === 0 && startsBare)) return { ok: false, why: "entity", culprit: w };
  }
  if (!/[.!?]$/.test(sentence.trim())) return { ok: false, why: "unfinished", culprit: sentence.slice(-20) };
  return { ok: true, used };
}

export function fillNote(raw, facts) {
  const text = raw.replace(SLOT_RE, (_, name) => facts.slots[name]);
  return text.charAt(0).toUpperCase() + text.slice(1);
}

export const flaggedAs = (flagged, s) => ({ ok: false, why: flagged.get(s), culprit: s.slice(0, 40) });

export function vetNote(text, facts, { flagged = null } = {}) {
  const parsed = parseNote(text);
  const raw = slotKnown(parsed, facts);
  if (raw === null) return { ok: false, why: "unparsable", culprit: "", dropped: [] };
  if (CHAT.test(raw)) return { ok: false, why: "chat", culprit: "", dropped: [] };
  const lim = noteLimits(facts);
  if (raw.length > lim.raw * 2) return { ok: false, why: "overlong", culprit: "", dropped: [] };
  const sentences = splitSentences(raw);
  const kept = [];
  const dropped = [];
  for (const s of sentences) {
    const v = flagged && flagged.has(s) ? flaggedAs(flagged, s) : vetSentence(s, facts);
    if (v.ok) kept.push({ s, used: v.used });
    else dropped.push({ why: v.why, culprit: v.culprit });
  }
  const fits = (list) => {
    const joined = list.map((k) => k.s).join(" ");
    return joined.length <= lim.raw && fillNote(joined, facts).length <= FALL_NOTE.textMax;
  };
  let chosen = kept.slice(0, lim.sentences);
  while (chosen.length > 1 && !fits(chosen)) chosen = chosen.slice(0, -1);
  const out = chosen.map((k) => k.s).join(" ");
  const slots = new Set(chosen.flatMap((k) => k.used));
  const first = dropped[0] || { why: "", culprit: "" };
  if (!chosen.length) return { ok: false, why: first.why || "empty", culprit: first.culprit, dropped };
  if (slots.size < FALL_NOTE.slotsMin) return { ok: false, why: "ungrounded", culprit: [...slots].join(","), dropped };
  if (out.length > lim.raw) return { ok: false, why: "overlong", culprit: "", dropped };
  const filled = fillNote(out, facts);
  if (filled.length > FALL_NOTE.textMax) return { ok: false, why: "overlong", culprit: "", dropped };
  return { ok: true, raw: out, text: filled, sentences: kept.map((k) => k.s), dropped: dropped.concat(kept.slice(chosen.length).map(() => ({ why: "extra", culprit: "" }))) };
}

const LEAD_SAID = Object.freeze({
  open: (f) => {
    const s = f.slots;
    if (!s.sizeOi) return "The best print was larger than most for this contract's open interest";
    return f.ratios.sizeOi > 1
      ? "The best print alone was {{sizeOi}} the contract's open interest, so not all of it can close earlier positions"
      : "The best print alone was {{sizeOi}} the contract's open interest";
  },
  lever: (f) => (f.slots.lever && f.slots.away ? "The best print's leverage was {{lever}}, with its strike {{away}} out of the money" : "The best print carried high leverage for its premium"),
  urge: (f) => (f.slots.sweeps ? "{{sweeps}} of the prints swept several exchanges" : "The prints paid above the midpoint, the side the rule reads as bought"),
  reach: (f) => (f.slots.reach && f.slots.mcap ? "The premium came to {{reach}} of the company's {{mcap}} market value" : "The premium was large against the company's market value"),
  crowd: (f) => (f.slots.volOi ? "The day's volume reached {{volOi}} the open interest" : "The day's volume ran above the open interest"),
});

export function normSentence(s) {
  const iv = s.ivGap ? "the best print was priced at {{ivGap}}" + (s.ivPct ? ", which stood at {{ivPct}}" : "") : null;
  if (s.stretch && iv) return "Its strike sits {{stretch}} from the price over the sessions left, and " + iv + ".";
  if (s.stretch) return "Its strike sits {{stretch}} from the price over the sessions left.";
  if (iv) return iv.charAt(0).toUpperCase() + iv.slice(1) + ".";
  return null;
}

export function ruleNote(facts) {
  const s = facts.slots;
  const what = s.right ? "{{right}} " : "";
  const many = facts.n > 1;
  const parts = [];
  let first = (s.prints && many ? "{{prints}} " + what + "prints" : "A " + what + "print") + " on {{ticker}}" + (s.expiry ? " for {{expiry}}" : "");
  if (s.premium) first += ", {{premium}}" + (many ? " in all" : "");
  first += ", bought on the ask side";
  if (many && s.strikes) first += " across {{strikes}} " + (facts.slots.strikes === "1" ? "strike" : "strikes");
  if (s.first) first += many && s.last ? " from {{first}} to {{last}}" : " at {{first}}";
  parts.push(first + ".");
  const lead = facts.leads[0];
  const said = lead ? LEAD_SAID[lead](facts) : "The rule scored it from the parts it could read";
  parts.push(said + "; the prints alone do not show whether the buyer holds the stock or closes other positions.");
  const more = [];
  const norm = normSentence(s);
  if (norm) more.push({ key: "norm", raw: norm });
  if (Object.hasOwn(FDA_RULE_SAID, facts.fda)) more.push({ key: "fda", raw: FDA_RULE_SAID[facts.fda] });
  const breadth = breadthSentence(s);
  if (breadth) more.push({ key: "breadth", raw: breadth });
  const again = repeatSentence(facts);
  if (again) more.push({ key: "repeat", raw: again });
  const joined = (list) => parts.concat(list.map((m) => m.raw)).join(" ");
  let keep = more;
  for (const key of RULE_SHED) {
    if (fillNote(joined(keep), facts).length <= FALL_NOTE.textMax) break;
    keep = keep.filter((m) => m.key !== key);
  }
  const raw = joined(keep);
  return { raw, text: fillNote(raw, facts) };
}

export const RULE_SHED = Object.freeze(["breadth", "norm", "repeat", "fda"]);

export function noteDue(cluster, prev, { dayLeft = Infinity } = {}) {
  if (!cluster || !Number.isSafeInteger(cluster.s) || cluster.s < FALL_NOTE.at || !(dayLeft > 0)) return false;
  if (!prev) return true;
  return prev.k < FALL_NOTE.perCluster && finite(cluster.pc) && cluster.pc >= FALL_NOTE.again * prev.pc;
}

export function noteOf(facts, said, at, prev = null) {
  const model = said && said.by === "model" && typeof said.text === "string" && said.text.length > 0 && said.text.length <= FALL_NOTE.textMax && typeof said.raw === "string";
  const rule = model ? null : ruleNote(facts);
  return {
    v: FALL_NOTE.v,
    ck: facts.ck,
    t: facts.t,
    r: facts.r,
    e: facts.e,
    at,
    by: model ? "model" : "rule",
    text: model ? said.text : rule.text,
    model: model && typeof said.modelName === "string" ? said.modelName.slice(0, 60) : null,
    guard: said && typeof said.guard === "string" ? said.guard.slice(0, 40) : null,
    s: facts.s,
    pc: facts.pc,
    n: facts.n,
    k: prev && Number.isSafeInteger(prev.k) ? prev.k + 1 : 1,
  };
}

export function validNote(n) {
  return !!n && typeof n === "object" && n.v === FALL_NOTE.v && typeof n.ck === "string" && typeof n.t === "string"
    && (n.by === "model" || n.by === "rule") && typeof n.text === "string" && n.text.length > 0 && n.text.length <= FALL_NOTE.textMax
    && finite(n.at) && Number.isSafeInteger(n.k) && n.k >= 1 && finite(n.pc);
}

export function notesSent(notes, max = FALL_NOTE.sent) {
  return [...notes]
    .filter(validNote)
    .sort((a, b) => b.at - a.at || (a.ck < b.ck ? -1 : a.ck > b.ck ? 1 : 0))
    .slice(0, max)
    .map((n) => ({ ck: n.ck, t: n.t, r: n.r, e: n.e, at: n.at, by: n.by, text: n.text, model: n.model, s: n.s, pc: n.pc, n: n.n, k: n.k }));
}

export const FALL_ALERT = Object.freeze({ v: 1, rowMax: FALL_LIMITS.alertsSent, headlineMax: FALL_LIMITS.headlineMax });

const HIDDEN_RE = /[\u0000-\u001f\u007f-\u009f\u00ad\u061c\u200b-\u200f\u2028-\u202e\u2060-\u2069\ufeff]/g;

export function plainHeadline(h, max = FALL_ALERT.headlineMax) {
  if (typeof h !== "string") return null;
  const t = h.replace(HIDDEN_RE, " ").replace(/\s+/g, " ").trim();
  if (!t) return null;
  if (t.length <= max) return t;
  const cut = t.slice(0, max - 1);
  const at = cut.lastIndexOf(" ");
  return (at > max / 2 ? cut.slice(0, at) : cut).replace(/[\s.,;:]+$/, "") + "\u2026";
}

const newsAfterOf = (na) => (na && finite(na.ts) && Number.isSafeInteger(na.min) && na.min >= 0 ? { ts: na.ts, min: na.min, h: plainHeadline(na.h) } : null);

export function othersOk(c) {
  const ok = c && Number.isSafeInteger(c.ox) && c.ox >= 0 && Number.isSafeInteger(c.oxp) && c.oxp >= 0 && (c.ox > 0 || c.oxp === 0);
  return ok ? { ox: c.ox, oxp: c.oxp, oxf: c.oxf === 1 ? 1 : 0 } : { ox: null, oxp: null, oxf: 0 };
}

const PEER_RE = /^[A-Z][A-Z0-9.-]{0,9}$/;

export function peersOk(c) {
  const list = c && Array.isArray(c.pn) ? c.pn : null;
  const ok = !!c && Number.isSafeInteger(c.pk) && c.pk >= 0 && c.pk <= FALL_PEERS.max && Number.isSafeInteger(c.pf) && c.pf >= 0 && c.pf <= c.pk
    && !!list && list.length === c.pf && list.every((q) => typeof q === "string" && PEER_RE.test(q) && q !== c.t) && new Set(list).size === list.length;
  return ok ? { pk: c.pk, pf: c.pf, pn: list.slice() } : { pk: null, pf: null, pn: [] };
}

export function alertOf(cluster, note = null, session = null) {
  const c = cluster;
  if (!c || typeof c.ck !== "string" || typeof c.t !== "string" || (c.r !== "c" && c.r !== "p") || !realDay(c.e)) return null;
  if (!finite(c.ss) || !finite(c.s) || !finite(c.pc) || !Number.isSafeInteger(c.n) || c.n < 1) return null;
  const said = validNote(note) && note.ck === c.ck ? { by: note.by, text: note.text, at: note.at, k: note.k } : null;
  return {
    v: FALL_ALERT.v, id: c.ck, ts: c.ss, session: realDay(session) ? session : null,
    t: c.t, r: c.r, e: c.e, s: c.s, top: finite(c.top) ? c.top : null, bk: finite(c.bk) && c.bk > 0 ? c.bk : null, n: c.n, ct: finite(c.ct) ? c.ct : null, pc: c.pc,
    ks: Number.isSafeInteger(c.ks) ? c.ks : null, sw: Number.isSafeInteger(c.sw) ? c.sw : null,
    first: finite(c.first) ? c.first : null, last: finite(c.last) ? c.last : null, note: said,
    z: finite(c.z) ? c.z : null, ivg: finite(c.ivg) ? c.ivg : null, ivp: finite(c.ivp) ? c.ivp : null,
    fd: fdaCodeOk(c.fd) ? c.fd : null, fdw: fdaCodeOk(c.fd) && fdaWindowOk(c.fdw) ? c.fdw : null,
    nb: Number.isSafeInteger(c.nb) && c.nb >= 0 ? c.nb : null, na: newsAfterOf(c.na), nau: c.nau === 1 ? 1 : 0,
    ...othersOk(c),
    ...peersOk(c),
  };
}

export function alertsOf(meta, notes) {
  if (!meta || typeof meta !== "object" || !realDay(meta.session) || !Array.isArray(meta.alerts)) return [];
  const byCk = notes instanceof Map ? notes : new Map();
  const out = [];
  for (const c of meta.alerts.slice(0, FALL_ALERT.rowMax)) {
    const row = alertOf(c, byCk.get(c && c.ck), meta.session);
    if (row) out.push(row);
  }
  return out;
}
