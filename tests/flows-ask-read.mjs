import assert from "node:assert/strict";
import { ASK_NAMES, ASK_TODAY, QUESTIONS } from "./lib/ask-questions.mjs";
import { loadAsk } from "./lib/ask-variant.mjs";
import { ACCEPTED, REFUSED, REPLY_DATES, REPLY_NAMES, REPLY_PLACES } from "./lib/ask-replies.mjs";
import { mulberry32 } from "../shared/flows-stats.js";
import { COMMON } from "../shared/flows-ask-read-words.js";
import { DEFS, askable, defOf, keyOfWords } from "../shared/flows-define.js";
import { followUps } from "../shared/flows-bar-next.js";
import { starters } from "../shared/flows-bar-rank.js";
import { ASK_TOOLS } from "../shared/flows-ask-tools.js";

const LEAVES = ["read", "read-names", "row", "plan", "say", "read-when", "read-toks"];
async function load(file = null, transforms = []) {
  const at = file ? "shared/flows-ask-" + file + ".js" : null, [R, N, W, P, S, D, K] = await Promise.all(LEAVES.map((x) => loadAsk(at, transforms, "shared/flows-ask-" + x + ".js")));
  const table = N.nameTable(ASK_NAMES);
  return { ...R, ...N, ...W, ...P, ...S, ...D, ...K, table, read: (q, o = {}) => R.readQuestion(q, { table: o.table || table, today: o.today || ASK_TODAY, subject: o.subject || null, keyOf: keyOfWords, titleOf: (k) => (defOf(k) || {}).title || null }) };
}

const modeOf = (r) => (r.stop ? "stop" : r.whole ? undefined : "open");
const settled = (line) => line.replace(/ \u00b7 ~[^~]*~/g, "").replace(/[()]/g, "");

function keyed(M) {
  const out = [];
  for (const [q, o, want, mode] of QUESTIONS) { const r = M.read(q, o); if (r.line !== want || modeOf(r) !== mode) out.push("\u201c" + q + "\u201d reads as " + r.line + " [" + modeOf(r) + "], written " + want + " [" + mode + "]"); }
  return out;
}

const FAKE = [["2026-12-24", 3], ["2027-01-15", 17], ["2028-01-21", 272]].map(([e, n]) => ({ e, n }));
let edits = 0;
function turned(M) {
  const out = [];
  for (const [q, o] of QUESTIONS) {
    const r = M.read(q, o);
    if (r.stop || !r.say) continue;
    const again = M.read(r.say);
    if (settled(again.line) !== settled(r.line)) out.push("\u201c" + q + "\u201d says itself as \u201c" + r.say + "\u201d, which reads as " + again.line);
    const row = M.settle(M.rowOut(r), r.asks.filter((x) => /^(?:odds|contract|smile)$/.test(x.kind) && x.names.length).map((x) => ({ kind: x.kind, read: { t: x.names[0].t, exp: "2027-01-15", dates: FAKE } })));
    row.asks.forEach((a, i) => row.clauses[i].chips.forEach((c) => {
      const chip = c.k === "name" ? { ...c, rivals: ["AMD"] } : c, level = c.k === "side" || c.k === "contract" ? M.levelNow(a) : null, list = M.optionsOf(a, chip, { today: ASK_TODAY });
      if (new Set(list.map((x) => x.text)).size !== list.length) out.push("the menu of " + c.text + " in \u201c" + q + "\u201d offers one thing twice: " + list.map((x) => x.text).join(", "));
      if (list.filter((x) => x.on).length > 1) out.push("the menu of " + c.text + " in \u201c" + q + "\u201d marks two as chosen");
      for (const { text, set } of list) { const now = M.clauseOf(M.edited(row.asks, i, set)[i]).chips.map((x) => x.text); if (!now.some((x) => x === text || x.endsWith(" " + text))) out.push("the menu of " + c.text + " in \u201c" + q + "\u201d offers " + text + " and gives " + now.join(", ")); }
      for (const set of list.map((x) => x.set).concat(level ? [M.levelled(a, 42)] : [])) {
        const asks = M.edited(row.asks, i, set).map((x) => ({ ...x, unread: [], lost: [] })), say = M.sayOf(asks), want = settled(M.lineOf(asks.map((x) => M.clauseOf(x)))), back = M.read(say);
        edits++;
        if (settled(back.line) !== want || !(back.whole || back.stop)) out.push("pressing " + c.text + " in \u201c" + q + "\u201d says \u201c" + say + "\u201d, meant " + want + ", reads as " + back.line);
      }
    }));
  }
  return out;
}

const num = (v) => { const s = (Math.round(v * 100) / 100).toString(); return s; };
const ORDER = { gexAdv: ["most positive", "most negative"], chg: ["largest", "lowest"], mcap: ["largest", "smallest"] };
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const banded = (r, p) => (r.lo < 0 && r.hi > 0 ? (r.out ? "outside \u2212" + p(r.lo) + " to +" : "between \u2212" + p(r.lo) + " and +") + p(r.hi) : r.lo > 0 ? "up " + p(r.lo) + " to " + p(r.hi) : "down " + p(r.hi) + " to " + p(r.lo));
const WALLS = { call: "the call wall", put: "the put wall", flip: "the gamma flip", pain: "max pain", peak: "the largest strike", all: "its levels" };
const VOL_SAID = { term: "term structure", rv: "realised volatility", vrp: "volatility premium", iv: "implied volatility" };
function saidOfCall(c) {
  const when = c.when ? [c.when.text] : [];
  if (c.name === "odds" && c.central !== undefined) return [c.ticker, "finishes", "middle " + num(c.central * 100) + "%", ...when];
  if (c.name === "odds") {
    const p = (v) => num(Math.abs(v) * 100) + "%", at = c.at ? WALLS[c.at] : num(c.price), side = c.range ? (c.range.unit === "price" ? (c.range.out ? "outside " + num(c.range.lo) + " to " + num(c.range.hi) : "between " + num(c.range.lo) + " and " + num(c.range.hi)) : c.range.lo + c.range.hi !== 0 ? banded(c.range, p) : c.range.out ? "more than " + p(c.range.hi) + " either way" : "within " + p(c.range.hi))
      : c.add !== undefined ? (c.add > 0 ? "up $" : "down $") + num(Math.abs(c.add)) + " or more" : c.move === 0 ? (c.dir === null ? "higher or lower?" : c.dir === "above" ? "higher" : "lower") : c.move !== undefined ? (c.move > 0 ? "up " : "down ") + p(c.move) + ((c.move > 0) === (c.dir === "above") ? " or more" : " or less")
        : c.touch && !(c.stay && c.dir) ? at : c.dir ? c.dir + " " + at : "above or below " + at + "?";
    return [c.ticker, c.stay ? (c.dir ? "stays" : "never touches") : c.touch ? "touches" : "finishes", side, ...when];
  }
  if (c.name === "contract") return [c.ticker, num(c.strike) + (c.right === "C" ? " call" : " put"), ...(c.greek ? [{ even: "breakeven", iv: "implied volatility" }[c.greek] || c.greek] : []), ...(c.judge ? ["rich or cheap?"] : []), ...when];
  if (c.name === "move") return [c.ticker, c.report ? { last: "on its last report", most: "its largest", usual: "on its past reports" }[c.past] || "through its report" : "over " + c.sessions + (c.sessions === 1 ? " session" : " sessions")];
  if (c.name === "gamma") return [c.ticker, ...(c.level ? [WALLS[c.level]] : [])];
  if (c.name === "smile") return [c.ticker, "smile", ...when];
  if (c.name === "vol") return [c.ticker, ...(c.lead ? [VOL_SAID[c.lead]] : [])];
  if (c.name === "pair") return [...c.tickers, c.beta ? "beta" : "correlation"];
  if (c.name === "rank" && !c.ticker) { const words = c.value ? ["richest", "cheapest"] : c.move ? ["largest", "smallest"] : ORDER[c.column] || ["highest", "lowest"]; return [words[c.order === "low" ? 1 : 0], c.sector ? "in " + c.sector : "every name", ...(c.move ? ["over " + c.move + (c.move === 1 ? " session" : " sessions")] : [])]; }
  if (c.name === "moves") return [{ up: "rose", down: "fell", both: "moved" }[c.side], c.count ? "how many" : "beyond " + c.k + " typical days", ...when];
  if (c.name === "flagged") return ["flagged flow", ...(c.ticker ? [c.ticker] : []), ...(c.right === "both" ? [] : [c.right]), ...(c.sector ? ["in " + c.sector] : []), ...when];
  if (c.name === "compare") return c.market ? [c.tickers.join(" and ")] : c.tickers;
  if (c.name === "board") return c.ticker ? [c.ticker] : [c.side === "down" ? "Bearish board" : "Bullish board"];
  if (c.name === "reports") return c.ticker ? [c.ticker, ...when] : ["reports", ...(c.sector ? ["in " + c.sector] : []), ...(c.time ? [{ bmo: "before the open", amc: "after the close" }[c.time]] : []), ...when];
  if (c.name === "events" || c.name === "tide") return when;
  if (c.name === "sectors") return [...(c.sector ? ["in " + c.sector] : []), ...(c.by === "chg" ? ["day change"] : []), ...when];
  if (c.ticker) return [c.ticker];
  return [];
}
const EXACT = new Set(["odds", "move", "contract", "smile", "moves", "flagged", "gamma", "board", "reports", "events", "tide", "sectors"]);
function carried(M) {
  const out = [];
  for (const [q, o] of QUESTIONS) {
    const r = M.read(q, o), plan = M.planOfRead(r);
    if (plan.calls.length > 4) out.push("\u201c" + q + "\u201d plans " + plan.calls.length + " lookups");
    for (const c of plan.calls) if (!Object.hasOwn(ASK_TOOLS, c.name)) out.push("\u201c" + q + "\u201d plans " + c.name + ", which is no lookup");
    if (r.stop) { if (plan.calls.length) out.push("\u201c" + q + "\u201d is refused and still plans " + plan.calls[0].name); continue; }
    const kept = r.asks.filter((a) => a.kind !== "none");
    if (kept.length && !plan.lead.length) out.push("\u201c" + q + "\u201d was read and plans nothing");
    const chips = r.row.flatMap((c) => c.chips).filter((c) => c.state !== "unread"), texts = chips.map((c) => c.text.replace(/^(?:by|on|in) (?=[A-Z\u201c0-9])/, "")), said = plan.lead.flatMap(saidOfCall);
    for (const s of said) if (!texts.some((t) => t === s || s === "smile" && t === "implied volatility" && plan.lead.some((c) => c.name === "smile" && c.level === true) || t === s.replace(/^(?:by|on|in) /, "") || t.endsWith(" " + s) || t === "on " + s)) out.push("\u201c" + q + "\u201d: the call holds " + s + ", the row does not (" + r.line + ")");
    if (kept.length === 1 && EXACT.has(plan.lead[0].name) && plan.lead.length === 1) for (const c of chips) if (!(c.k === "date" && c.state === "assumed") && !["topic", "end", "scope"].includes(c.k) && !said.some((s) => c.text === s || c.text.endsWith(" " + s))) out.push("\u201c" + q + "\u201d: the row says " + c.text + ", the call does not hold it (" + JSON.stringify(plan.lead[0]) + ")");
    for (const a of kept) if (a.when && !a.when.guess && !(a.when.kind === "today") && !plan.calls.some((c) => c.when && c.when.text === a.when.text)) out.push("\u201c" + q + "\u201d: the row says " + a.when.text + " and no lookup is told (" + r.line + ")");
    const fund = kept.flatMap((a) => a.names).find((n) => n.index);
    if (fund) for (const c of plan.calls) if (c.name === "contract" || c.price !== undefined || c.add !== undefined || c.range && c.range.unit === "price") out.push("\u201c" + q + "\u201d: a level of " + fund.index + " is laid on " + c.ticker);
  }
  return out;
}

const DAY = 864e5, day = (iso, n) => new Date(Date.parse(iso) + n * DAY).toISOString().slice(0, 10);
const DATES = [["", null], ["by Jan 15", ["2027-01-15", "2027-01-15"]], ["on January 15", ["2027-01-15", "2027-01-15"]], ["by 1/15", ["2027-01-15", "2027-01-15"]], ["by 15 January", ["2027-01-15", "2027-01-15"]], ["by Mar 19, 2028", ["2028-03-19", "2028-03-19"]], ["in January", ["2027-01-01", "2027-01-31"]], ["in March 2028", ["2028-03-01", "2028-03-31"]], ["today", ["2026-12-21", "2026-12-21"]], ["tonight", ["2026-12-21", "2026-12-21"]], ["tomorrow", ["2026-12-22", "2026-12-22"]], ["this week", ["2026-12-21", "2026-12-25"]], ["next week", ["2026-12-28", "2027-01-01"]], ["by Friday", ["2026-12-25", "2026-12-25"]], ["by 2027-02-19", ["2027-02-19", "2027-02-19"]]];
const ABOVE = ["above", "over", "at least", "more than", "higher than", "no less than", "greater than", "at or above", "not below", ">"], BELOW = ["below", "under", "less than", "at most", "lower than", "no more than", "no higher than", "at or below", "not above", "<"];
const PRICES = [["300", 300], ["$300", 300], ["42.50", 42.5], ["1,250", 1250], ["$1,250.75", 1250.75], ["7", 7]];
const WHO = [["AAPL", "AAPL"], ["nvda", "NVDA"], ["disney", "DIS"], ["Exxon", "XOM"], ["TSLA", "TSLA"], ["$MU", "MU"], ["harborline", "SYH106"]];
function grammar(M, runs = 2400) {
  const out = [], rng = mulberry32(20261222), one = (list) => list[Math.floor(rng() * list.length)];
  for (let k = 0; k < runs; k++) {
    const [who, t] = one(WHO.slice(0, 6)), [amount, price] = one(PRICES), [when, span] = one(DATES), touch = rng() < 0.2, turned = !touch && rng() < 0.3, up = rng() < 0.5, side = one(up ? ABOVE : BELOW), lead = one(["chance", "odds", "what is the chance", "probability"]);
    const verb = touch ? one(["hits", "touches", "reaches", "gets to"]) : turned ? one(["does not finish", "doesn't close", "will not end"]) : one(["finishes", "closes", "ends", "is", "settles"]);
    const q = [lead, who, verb, touch ? "" : side, amount, when].filter(Boolean).join(" "), c = M.planOfRead(M.read(q)).lead[0];
    const dir = (up ? "above" : "below") === "above" !== turned ? "above" : "below";
    if (!c || c.name !== "odds" || c.ticker !== t || c.price !== price || Boolean(c.touch) !== touch || (!touch && c.dir !== dir) || (span ? !c.when || c.when.from !== span[0] || c.when.to !== span[1] : c.when !== undefined)) out.push("\u201c" + q + "\u201d plans " + JSON.stringify(c) + ", meant " + t + " " + (touch ? "touches" : dir) + " " + price + " " + JSON.stringify(span));
    if (out.length > 20) break;
  }
  return out;
}

function steady(M) {
  const out = [];
  for (const [q, o, want, mode] of QUESTIONS) {
    if (mode !== undefined) continue;
    const odd = M.read(q.replace(/[?.]$/, "") + " zorbly", o);
    if (!odd.line.includes("~zorbly~") && !/zorbly~/.test(odd.line) || odd.whole) out.push("a word nobody knows is passed over in \u201c" + q + "\u201d: " + odd.line);
    const swapped = q.replace(/\bNVDA\b/g, "TSLA");
    if (swapped !== q && !/TSLA/.test(q) && !o.subject) { const r = M.read(swapped, o); if (r.line !== want.replace(/\bNVDA\b/g, "TSLA")) out.push("another name changes more than the name in \u201c" + swapped + "\u201d: " + r.line); }
  }
  return out;
}

const PLAIN = "shared legs reading estate clock docs held site reader basis pass past mode leaf pending stats learning sections shell garch batch deadline header quotes string load width scope cost sets cell plain newest given median stops fill slice match neither grade clean loads staging role optional crons links requests ranked recorded cold warnings said seen logs taken thin dead estimate variable bands invented ready gates declared expired dollars lens cent wins excluded stores tabs self contrast paid channels finds seed hands fills loading scored clip came trace trips trailing black lane sorted walk completed timer along raise modes delay reached alter grades edges stack posts inner scales paused touched task shock stock reserved structural drag alive blank learn executed core patch gross winter recovery tally standing laws heading provider hosts halt healthy sleep trail laid settings breach isolation season closures loss letter shorter firm closest lease collapse numbered half shot faint charged solid drive noted calm lone following mostly saving debt stuck orange rare fully".split(" ");
const TYPOS = "earings earnings|earnigns earnings|volatilty volatility|voltility volatility|implid implied|expencive expensive|probabilty probability|chnace chance|cahnce chance|finsih finish|finshes finishes|clsoe close|abvoe above|abov above|belwo below|betwen between|gama gamma|skwe skew|flwo flow|optins options|calsl calls|cehap cheap|chepest cheapest|tommorow tomorrow|januray january|thrusday thursday|firday friday|highets highest|lowets lowest|bigest biggest|secotr sector|makret market|insidrs insiders|bullsh bullish|berish bearish|srtike strike|exipry expiry|contarct contract|percnt percent|todya today|intrest interest|sqeeze squeeze|straddel straddle".split("|").map((x) => x.split(" "));
function spelled(M) {
  const word = (w) => { const t = M.tokenize("NVDA " + w).toks[1]; return t && t.w; };
  return PLAIN.filter((w) => word(w) !== w).map((w) => "the word " + w + " is taken for " + word(w)).concat(TYPOS.filter(([w, to]) => word(w) !== to).map(([w, to]) => w + " is not mended to " + to));
}

const WORDS = [...COMMON].filter((w) => /^[a-z]{3,}$/.test(w) && !ASK_NAMES.nm.some((x) => String(x).toLowerCase().split(/[^a-z]+/)[0] === w));
function listings(M) {
  const out = [], more = M.nameTable({ t: ASK_NAMES.t.concat(WORDS.map((_, i) => "SYZ" + (1000 + i))), nm: ASK_NAMES.nm.concat(WORDS.map((w) => w[0].toUpperCase() + w.slice(1) + " Holdings Inc")) });
  for (const [q, o, want] of QUESTIONS) { const r = M.read(q, { ...o, table: more }); if (r.line !== want && /SYZ/.test(r.line)) out.push("with " + WORDS.length + " new listings \u201c" + q + "\u201d becomes " + r.line); }
  for (const w of WORDS) for (const q of ["is the " + w + " worth a look today", "what does " + w + " say about flow", "why is there so much " + w]) { const r = M.read(q, { table: more }); if (/SYZ/.test(r.line)) out.push("a listing named after " + w + " takes over \u201c" + q + "\u201d: " + r.line); }
  return out;
}

const VIEW = { kind: "name", t: "NVDA", px: 141.05 };
function offered(M) {
  const list = new Set(["overview", "market", "events", "long", "short", "moves", "macro"].flatMap((p) => starters(p)).concat(starters("ticker", "NVDA")));
  for (const v of [VIEW, { kind: "compare", names: ["AMD", "NVDA"] }, { kind: "tide" }, { kind: "sectors", rows: [["Energy", 9762082, "XLE"], ["Technology", -92900000, "XLK"]] }, { kind: "sectors", mark: "Energy", rows: [["Energy", 9762082, "XLE"], ["Technology", -92900000, "XLK"]] }, { kind: "screen", rows: [["AMD"], ["NVDA"]] }, { kind: "partners", t: "NVDA", rows: [["AMD"]] }, { kind: "flagged", rows: [] }]) for (const q of followUps([v])) list.add(q);
  for (const q of followUps([])) list.add(q);
  for (const k of Object.keys(DEFS)) for (const q of [askable(k), askable(k, "NVDA")]) if (q) list.add(q);
  return [...list].filter((q) => !M.read(q).whole).map((q) => "the site offers \u201c" + q + "\u201d and reads " + M.read(q).line);
}

const ENDS = ["2026-12-24", "2026-12-31", "2027-01-08", "2027-01-15", "2027-01-22", "2027-01-29"];
const pick = (w, days) => { const at = (d) => Math.abs(Date.parse(d) - Date.parse(w.aim || w.to)); return days.filter((d) => d >= w.from && d <= w.to).sort((a, b) => at(a) - at(b))[0] || null; };
const SPANS = [["by 2028", null], ["in 2028", null], ["in 3 months", null], ["by summer", null], ["by March", null], ["in June", null], ["by Q2", null], ["in 6 weeks", "2027-01-29"], ["in 2 weeks", "2027-01-08"], ["in January", "2027-01-15"], ["by end of January", "2027-01-29"], ["by year end", "2026-12-31"], ["this week", "2026-12-24"], ["next month", "2027-01-15"], ["in 10 sessions", "2027-01-08"], ["on Jan 22", "2027-01-22"], ["in 5 days", "2026-12-24"]];
function windows(M) {
  const out = [];
  for (const [text, want] of SPANS) { const c = M.planOfRead(M.read("chance NVDA finishes above 160 " + text)).lead[0], got = c && c.when ? pick(c.when, ENDS) : "none"; if (got !== want) out.push("\u201c" + text + "\u201d is answered for " + got + ", meant " + want + " " + JSON.stringify(c && c.when)); }
  const t = M.planOfRead(M.read("chance SPY closes above 735 today")).lead[0];
  if (!t || !t.when || t.when.kind !== "today") out.push("today is not today: " + JSON.stringify(t));
  return out;
}

function hostile(M) {
  const out = [];
  for (const q of [null, undefined, 7, {}, "", "   ", "?", "\u202e\u0000\u200b", "a".repeat(9000), "above ".repeat(300), "NVDA ".repeat(200), "__proto__ constructor toString", "$$$ %%% ((( ]]]", "chance NVDA above " + "9".repeat(80), "<img src=x onerror=1> nvda", "chance NVDA finishes above 0", "chance NVDA between 5 and 5", "between between between", "if if if", "not not not nvda", "\u0130\u0131\u00df above 5"]) {
    const t0 = performance.now(); let r = null;
    try { r = M.read(q); } catch (e) { out.push(JSON.stringify(q) + " throws " + e.message); continue; }
    if (!r || !Array.isArray(r.row) || typeof r.line !== "string" || r.asks.length > 3) out.push(JSON.stringify(q) + " gives no bounded row");
    if (performance.now() - t0 > 400) out.push("a hostile question took " + (performance.now() - t0).toFixed(0) + " ms");
    if (M.planOfRead(r).calls.some((c) => c.price !== undefined && !(c.price > 0 && c.price < 1e7))) out.push(JSON.stringify(q) + " plans a price that is no price");
  }
  return out;
}

const places = new Map(REPLY_PLACES.map((x) => [x.p, x]));
function replies(M) {
  const out = [], names = M.namesFor(REPLY_NAMES.map((x) => x[0]), new Map(REPLY_NAMES)), o = { places, names, dates: REPLY_DATES };
  for (const [text, want] of REFUSED) { const r = M.checkSay(text, o); if (r.ok || !want.split("|").includes(r.code)) out.push("\u201c" + text + "\u201d should be refused for " + want + " and " + (r.ok ? "passes" : "is refused for " + r.code)); }
  for (const [text, want] of ACCEPTED) { const r = M.checkSay(text, o); if (r.text !== want) out.push("\u201c" + text + "\u201d should print " + want + " and " + (r.ok ? "prints " + r.text : "is refused: " + r.why)); }
  const fact = (id, say, ...put) => ({ id: "tool:" + id, say, put: put.map((k) => ({ ...places.get(k), dates: undefined })) }), held = M.sayPlaces([fact("odds/SYA101/2027-01-15/300/below", "On Dec 18 options priced a 27% chance that SYA101 finishes below 300 on Jan 15.", "SYA101.odds"), fact("odds/SYA101/2027-01-15/spot", "SYA101 closed at 320.11 on Dec 18.", "SYA101.px"), fact("name/SYA101/iv", "SYA101's 30-day implied volatility was 58.4% at the close of Dec 18.", "SYA101.iv30")]), dated = [...held.values()].map((x) => x.p + " " + x.dates.join("+")).join(", ");
  if (dated !== "SYA101.odds Jan 15, SYA101.px Dec 18, SYA101.iv30 Dec 18") out.push("a figure carries another's date: " + dated);
  if (M.checkSay("SYA101 implies [[SYA101.iv30]] a year.", { ...o, told: "SYA101's volatility is 58.4%, rich." }).ok) out.push("a sentence that repeats the printed line passes");
  for (const [raw, want] of [["{\"say\":\"x\"}", "x"], ["```json\n{\"say\":\"y\"}\n```", "y"], ["x", null], ["[]", null], ["{\"say\":7}", null]]) if (M.parseSay(raw) !== want) out.push("the reply " + raw + " parses to " + M.parseSay(raw));
  const p = M.sayPrompt({ question: "q", line: "l", places, told: "t", refused: "it was long" });
  if (![...places.keys()].every((k) => p.user.includes("[[" + k + "]]")) || !p.user.includes("it was long") || !p.user.includes("Already printed: t")) out.push("the prompt leaves a place, the printed line or the reason out");
  return out;
}

const BACK = [["nvda last week", "2026-12-14", "2026-12-18"], ["nvda yesterday", "2026-12-18", "2026-12-18"], ["is aapl up this week", "2026-12-21", "2026-12-21"], ["how much is tsla up this month", "2026-12-01", "2026-12-21"], ["nvda last month", "2026-11-01", "2026-11-30"], ["nvda ytd", "2026-01-01", "2026-12-21"], ["how has spy done this year", "2026-01-01", "2026-12-21"], ["how has spy done this quarter", "2026-10-01", "2026-12-21"], ["tsla past month", "2026-11-21", "2026-12-21"], ["how did amd do last year", "2025-01-01", "2025-12-31"], ["how did amd do on friday", "2026-12-18", "2026-12-18"], ["how has the market done this year", "2026-01-01", "2026-12-21"], ["how was the market last week", "2026-12-14", "2026-12-18"]];
const GONE = [["tide this month", "tide", "2026-12-01"], ["sector rotation this year", "sectors", "2026-01-01"], ["how did energy do this month", "sectors", "2026-12-01"], ["top movers this month", "moves", "2026-12-01"], ["flow this month", "flagged", "2026-12-01"]];
function spans(M) {
  return GONE.flatMap(([q, name, from]) => { const c = M.planOfRead(M.read(q)).lead[0]; return c && c.name === name && c.when && c.when.from === from && c.when.to === ASK_TODAY ? [] : ["\u201c" + q + "\u201d looks at " + JSON.stringify(c && c.when) + ", meant " + from + " until today"]; }).concat(BACK.flatMap(([q, from, to]) => { const c = M.planOfRead(M.read(q)).lead[0]; return c && c.name === "name" && c.when && c.when.from === from && c.when.to === to ? [] : ["\u201c" + q + "\u201d looks back over " + JSON.stringify(c && c.when) + ", meant " + from + " to " + to]; }));
}

const LED = [["nvda or amd whose vol is richer", "compare ivp"], ["nvda vs amd vrp", "compare vrp"], ["flow in spy vs qqq", "flagged SPY, flagged QQQ"], ["gex for spy and nvda", "gamma SPY, gamma NVDA"], ["nvda vs amd", "compare chg"], ["correlation between nvda and amd", "pair, compare, relations NVDA"], ["beta of nvda to amd", "pair, compare, relations NVDA"], ["who's down the most", "rank chg low, rank rvol high"], ["biggest winner today", "rank chg high, rank rvol high"], ["unusual volume", "rank rvol high, rank chg high"], ["meta googl earnings dates", "reports META, reports GOOGL"], ["spy qqq iwm gamma", "gamma SPY, gamma QQQ, gamma IWM"], ["nvda aapl skew", "smile NVDA, smile AAPL"], ["is the market pricing a bigger move in amd or nvda", "compare"], ["who is bigger nvda or apple", "compare mcap"], ["whats happening tomorrow", "events, reports"], ["names in backwardation", "rank ts high"], ["highest contango", "rank ts low"], ["how is the market doing", "compare chg, tide"], ["how was the market last week", "name SPY, vol SPY"]];
function led(M) {
  return LED.flatMap(([q, want]) => { const got = M.planOfRead(M.read(q)).calls.map((c) => [c.name, c.ticker, c.by, c.column, c.order].filter(Boolean).join(" ")).join(", "); return got.startsWith(want) ? [] : ["\u201c" + q + "\u201d is answered by " + got + ", meant " + want + " first"]; });
}

const HOLDINGS = [["i own 500 shares of nvda at 120, is its vol rich", ["500", "120"]], ["bought 200 nvda at 118.50 should i sell", ["200", "118.50"]], ["my 1,200 tsla shares are down", ["1,200"]], ["i have $50k in spy what is the expected move", ["50"]], ["short 10 contracts of nvda 150c jan 15", ["10 "]], ["is nvda rich, my cost basis is 98.40", ["98.40"]], ["avg 131.20 on amd, chance it gets back to 140 by feb", ["131.20"]], ["got in at 88 on pltr", ["88"]], ["long 3 lots amd 520 calls", ["3 "]]], HOLDS_NOTHING = ["chance nvda finishes above 160 by jan 15", "nvda 150c jan 15", "spy between 700 and 740 by jan 8", "names under 20 iv rank", "nvda up 10% by jan 15", "is the nvda 150 call cheap", "top 10 gainers"];
function held(M) {
  const told = (q) => M.sayPrompt({ question: q, line: "", places: new Map() }).user.split("\n")[0].slice("Question: ".length);
  return HOLDINGS.flatMap(([q, gone]) => gone.filter((x) => told(q).includes(x)).map((x) => "a model is told " + x.trim() + " of \u201c" + q + "\u201d: " + told(q))).concat(HOLDS_NOTHING.filter((q) => told(q) !== q).map((q) => "a question that holds nothing is told as " + told(q)));
}

const BATTERIES = { keyed, turned, carried, grammar, steady, spelled, listings, offered, windows, spans, led, held, hostile, replies };
const whole = await load();
const at = Date.now(), counts = {};
for (const [name, run] of Object.entries(BATTERIES)) { const t = Date.now(), bad = run(whole); counts[name] = Date.now() - t; assert.deepEqual(bad.slice(0, 12), [], name.toUpperCase() + ": " + bad.length + " wrong"); }
const honest = edits;

const PLANTS = [
  ["whose volatility is richer is answered by its level", "plan", [["q.about || q.judged ? { by: q.about || \"ivp\" } : ", ""]], ["led"]],
  ["the measure named for two names is thrown away", "read", [["...(about ? { about } : {}), ...(judged ? { judged } : {}), right:", "right:"]], ["keyed"]],
  ["a range of nine in ten is a move of ninety percent", "read-toks", [["if (m && !m[1] && Number(m[2]) >= 50 && CENTRAL.test(next))", "if (false)"]], ["keyed"]],
  ["the hours of the market are its tide", "read", [["const steps = [hours, contract,", "const steps = [contract,"]], ["keyed"]],
  ["a loss of a percent is a hold inside it", "read", [["lost = Boolean(m) && /^los(?:es?|ing)$/.test(m.text)", "lost = false"]], ["keyed"]],
  ["a band across the price is its nearer side", "read", [["join === \"and\" && (between || outside)", "join === \"never\""]], ["keyed"]],
  ["the far end of a percent range is dropped", "read-toks", [["if (end && (end[2] || spelt)", "if (false && (end[2] || spelt)"]], ["keyed"]],
  ["a date no lookup uses is shown as read", "plan", [["name: \"name\", ticker: tickerOf(q), ...(q.when && q.when.kind !== \"today\" ? whenOf(q) : {}) }]", "name: \"name\", ticker: tickerOf(q) }]"]], ["carried"]],
  ["the day of a ranking struck", "read", [["sector, when: day1() }));\n      return true;", "sector, when: today1() }));\n      return true;"]], ["keyed"]],
  ["the week so far begins at the close", "read", [["when: back ? soFar(back.when, today) : today1()", "when: back ? back.when : today1()"]], ["spans"]],
  ["the year so far begins in the wrong year", "read-when", [["year: Y + \"-01-01\" }[", "year: (Number(Y) - 1) + \"-01-01\" }["]], ["spans"]],
  ["a condition that holds the only name is thrown away", "read", [["out.push(told ? [lead, m.j, \"cond\"] : [m.i, e, \"cond\"]);", "out.push([m.i, e, \"cond\"]);"]], ["keyed"]],
  ["the difference of two terms defines one", "read", [["if (both.length === 2 && both[0] && both[1] && both[0].key !== both[1].key) {", "if (false) {"]], ["keyed"]],
  ["a spread is a smile", "read", [["if (legs && m && way && ", "if (false && legs && m && way && "]], ["keyed"]],
  ["what two names are compared by is not said", "row", [["q.topic ? TOPICS[q.topic] : q.by ? MEASURE_SAID[q.by] : \"side by side\"", "q.topic ? TOPICS[q.topic] : \"side by side\""]], ["keyed"]],
  ["two flows are led by a comparison", "plan", [[" : each(q) || [sideBySide(q)]),", " : [sideBySide(q)]),"]], ["led"]],
  ["a correlation is led by a comparison", "plan", [["compare: (q) => (PAIR(q) ? [{ name: \"pair\", tickers: q.names.map((n) => n.t), beta: q.topic === \"beta\" }] : each(q)", "compare: (q) => (each(q)"]], ["led", "carried"]],
  ["two names side by side lead with volatility", "plan", [[" : q.topic ? {} : { by: \"chg\", wide: true }) });", " : {}) });"]], ["led"]],
  ["a term structure is read as volatility", "read", [["...(about ? { about } : {}), guess: bare", "guess: bare"]], ["keyed"]],
  ["how many rose is which rose", "read", [["...(many && t.guess === \"k\" ? { count: true } : {}),", ""]], ["keyed"]],
  ["the key levels are one number", "read-words", [["E(\"wall\", \"all\", \"key levels|levels|", "E(\"wall\", \"all\", \""]], ["keyed"]],
  ["the volume beside the biggest loser is the smallest", "plan", [[" || other === \"rvol\" ? \"high\"", " ? \"high\""]], ["led"]],
  ["a possessive without its mark is no name", "read-names", [["if (held && !covered(up)) { claim(held, p, 1); return; }\n", ""]], ["keyed"]],
  ["up or down is up", "read", [["{ move: 0, dir: null }) : level()", "{ move: 0, dir: \"above\" }) : level()"]], ["keyed"]],
  ["under twenty ranks the highest", "read", [["(near ? near.order : end || \"high\")", "(near ? near.order : \"high\")"]], ["keyed"]],
  ["call buying loses its side", "read-words", [["E(\"flow\", 1, \"", "E(\"flow\", 1, \"call buying|put buying|call flow|put flow|put trades|call trades|"]], ["keyed"]],
  ["a crash is merely lower", "read", [["return wild ? {", "return false ? {"]], ["keyed"]],
  ["a name nobody knows is SPY", "read", [["(odd ? null : carried[0]", "(false ? null : carried[0]"]], ["keyed"]],
  ["what a move would do is its chance", "read", [["supposed > a + 2) out.push([a, supposed + 1, \"cond\"]);", "supposed > a + 2) ;"]], ["keyed"]],
  ["a word on a name's page is about the market", "read", [["if (mine && is(", "if (false && is("]], ["keyed"]],
  ["two letters turned round are no name", "read-names", [["SLIPS.has(x) && ", "false && "]], ["keyed"]],
  ["the money of a sector is its flagged windows", "read", [["!sector || right !== null || !is(\"flow\")", "true || right !== null || !is(\"flow\")"]], ["keyed"]],
  ["the second strike is dropped", "read", [["twin ? [[s.strike, s.right], [twin.v, twin.right || s.right]] : [[s.strike, s.right]]", "[[s.strike, s.right]]"]], ["keyed"]],
  ["volatility for January is the 30-day figure", "read", [["    if (on) { use(", "    if (false) { use("]], ["keyed"]],
  ["Friday's moves are still to come", "read-when", [["wordSet(\"moves movers mover gainers losers was", "wordSet(\"was"]], ["keyed"]],
  ["gainers and losers are the gainers", "read", [["if (ends.size === 2 || crowd && is(\"high\") && is(\"low\"))", "if (false)"]], ["keyed"]],
  ["a price that carries its side loses it", "read", [["side = sideOf(m) || x.side || null", "side = sideOf(m)"]], ["keyed"]],
  ["five percent out of the money is a move of five percent", "read", [["&& !/^(?:otm|itm|out|in)$/.test(", "&& !/^(?:never)$/.test("]], ["keyed"]],
  ["implied below realised is two lists", "read", [["    if (spread) { ms.forEach(eat);", "    if (false) { ms.forEach(eat);"]], ["keyed"]],
  ["since is passed over", "read-words", [["E(\"cond\", 1, \"since|", "E(\"cond\", 1, \""]], ["keyed"]],
  ["a rally has no market", "read", [["(chance || future) && !odd && !priced.length", "false && !odd && !priced.length"]], ["keyed"]],
  ["less than is read as above", "read-words", [['E("below", 1, "below|under|beneath|less than|', 'E("below", 1, "below|under|beneath|']], ["keyed", "grammar"]],
  ["at most is not a side", "read-words", [["smaller than|at most|", "smaller than|"]], ["grammar"]],
  ["a negation is passed over", "read", [["const flipped = negs.length % 2 === 1", "const flipped = false"]], ["keyed", "grammar"]],
  ["today is a month away", "read-when", [['kind: "today", from: today, to: today, aim: today, text: "today", how: null, dte:', 'kind: "month", from: today, to: iso(now + 40 * DAY), aim: iso(now + 25 * DAY), text: "today", how: null, dte:']], ["windows", "grammar"]],
  ["by 2028 may be next month", "read-when", [["const aim = Date.parse(when.aim), days", "return when; const aim = Date.parse(when.aim), days"]], ["windows"]],
  ["a level of the index is laid on its fund", "row", [["const ix = pricedIndex(q);", "const ix = null;"]], ["keyed", "carried"]],
  ["the VIX is read as SPY", "read-names", [["...STAND_IN, VIX: null", '...STAND_IN, VIX: "SPY"']], ["keyed"]],
  ["a range is one tail", "read", [["return { range: { lo, hi, unit: \"price\", out: flipped ? !far : far } };", "return { price: lo, dir: \"above\" };"]], ["keyed", "carried"]],
  ["up or down is half", "read", [["return { range: { lo: -x.v, hi: x.v, unit: \"pct\", out: !flipped }, ...(sure ? {} : { guess: \"level\" }) };", "return { move: x.v, dir: \"above\" };"]], ["keyed"]],
  ["hits is read as finishes", "read-words", [['|a shot at|shot at|hit|hits|hitting|', '|hitting|']], ["keyed", "grammar"]],
  ["a lower-case word is a company", "read-names", [["    if (!said && !slot && !firm && !spoken) continue;", ""]], ["listings"]],
  ["hood gex is SPY's", "read-names", [["const spoken = either(p) || table.at.has(up) && (", "const spoken = either(p) || false && ("]], ["keyed"]],
  ["a company named after an app takes the word", "read-names", [["const spoken = either(p) || table.at.has(up) && (", "const spoken = either(p) || ("]], ["listings"]],
  ["cat or de is no pair", "read-names", [["const spoken = either(p) || ", "const spoken = "]], ["keyed"]],
  ["a word of another language is a name", "read-names", [["used.has(i) || taken(i) || alien[i]) return false; return true; };", "used.has(i) || taken(i)) return false; return true; };"], ["used.has(p) || taken(p) || alien[p] || NEVER.has(w[p])", "used.has(p) || taken(p) || NEVER.has(w[p])"], ["    if (abroad && tok.w.length <= 3 && !SURE.has(tok.w)) return;\n", ""]], ["keyed"]],
  ["next week abbreviated is a company", "read-toks", [["nxt", "nxtt"]], ["keyed"], true],
  ["the middle half is one side", "read", [["contract, structure, central, odds,", "contract, structure, odds,"], ["[contract, structure, central, odds].includes(step)", "[contract, structure, odds].includes(step)"]], ["keyed"], true],
  ["the middle half is lost on the way", "plan", [["...(q.central !== undefined ? { central: q.central } : q.range", "...(q.range"]], ["carried"]],
  ["a two percent day is four weeks away", "read", [["if (oneDay !== undefined && !when && ctx.tomorrow)", "if (false && ctx.tomorrow)"]], ["keyed"]],
  ["one in a hundred is a price", "read-toks", [["export const raresIn = (toks, taken = () =>", "export const raresIn = () => [];\nconst unusedRares = (toks, taken = () =>"]], ["keyed"]],
  ["an inverted curve is the flattest", "read", [["(?:selling|sellers|sales|dumping|unloading)|contango|crush", "(?:selling|sellers|sales|dumping|unloading)|inverted|backwardat|crush"], ["overbought|call heavy|inverted|backwardat|heavily", "overbought|call heavy|contango|heavily"]], ["keyed", "led"]],
  ["which is bigger is the day's change", "read", [["told(/^(?:bigger|larger|smaller|biggest|largest|smallest)$/).length ? \"mcap\" : null", "false ? \"mcap\" : null"]], ["keyed", "led"]],
  ["what a coming day holds is today's tide", "read", [["sectorOnly, agenda, market, plain, last];", "sectorOnly, market, plain, last];"]], ["keyed", "led"]],
  ["how it moved on its last report is the next one's price", "read", [["...(past ? { past } : {}), h:", "h:"]], ["keyed"]],
  ["the past reports asked for are lost", "plan", [["{ report: true, ...(q.past ? { past: q.past } : {}) }", "{ report: true }"]], ["carried"]],
  ["three names on gamma are compared by volatility", "plan", [["q.topic === \"gamma\" ? q.names.map((n) => ({ name: \"gamma\", ticker: n.t })) : ", ""]], ["led"]],
  ["near their flip ranks the longest gamma", "read", [["|| wide && is(\"wall\")) return false;", ") return false;"]], ["keyed"]],
  ["a day with no preposition is a deadline", "row", [["const ONE_DAY = Object.freeze({ day: \"on\" });", "const ONE_DAY = Object.freeze({ day: \"by\" });"]], ["keyed"]],
  ["a date is dropped when nothing is read", "read", [["  if (none) for (const w of whens) for (const k of range(w.i, w.j)) { used.delete(k); whole.add(k); }\n  else for", "  if (none) whens.forEach(eat);\n  else for"]], ["keyed"]],
  ["vol of vol is volatility", "read-words", [["E(\"unheld\", 1, \"vol of vol|volatility of volatility|vol of vols|vvix|", "E(\"unheld\", 1, \""]], ["keyed"]],
  ["don't show me is show me", "read-words", [["dont show me|dont show|dont give me|", ""]], ["keyed"]],
  ["a word's second name is enough", "read-names", [["if (t && !common && (table.size > 0 || t === subject || FUNDS.has(t))) claim(t, p, 1);", "if (t) claim(t, p, 1);"]], ["keyed", "listings"]],
  ["Disney is not on the list", "read-names", [["disney DIS|", ""]], ["keyed", "grammar"]],
  ["an unread word leaves the answer whole", "row", [['const open = asks.some((q) => q.kind === "none" || (q.unread || []).length > 0 ||', 'const open = asks.some((q) => q.kind === "none" ||']], ["keyed", "steady"]],
  ["an unread word is not shown", "read", [["    if (used.has(k) && !fixed) continue;", "    continue;"]], ["keyed", "steady"]],
  ["a condition is passed over", "read", [['out.push(told ? [lead, m.j, "cond"] : [m.i, e, "cond"]);', ""]], ["keyed"]],
  ["except is passed over", "read", [['out.push([m.i, e, "exc"]);', ""]], ["keyed"]],
  ["an ordinary word is a typo of ours", "read-toks", [["a.length < 6 && b.length < 7) return 0;", "a.length < 3) return 0;"]], ["spelled"]],
  ["two letters off is still a typo", "read-toks", [["return d === 2 && a.length < 9 ? 0 : d;", "return d;"]], ["spelled"]],
  ["lowest is a company", "read-names", [["w[p].length < 5 || COMMON.has(w[p]) || TAGGED.has(w[p]) ||", "w[p].length < 5 || COMMON.has(w[p]) ||"], ["ORDERS.has(w[p])", "false"]], ["keyed", "listings"]],
  ["a name read and not used is dropped", "read", [["for (const k of range(n.i, n.j)) used.delete(k);", ";"]], ["keyed"]],
  ["green says nothing", "read", [["&& !past || tint || overnight || swing || ending;", "&& !past;"]], ["keyed"]],
  ["beta is always the company", "read", [["define, crushed, beta, expected,", "define, crushed, expected,"]], ["keyed"]],
  ["the flip asked for is lost", "plan", [["...(q.level ? { level: q.level } : {})", ""]], ["carried"]],
  ["the greek asked for is lost", "plan", [["...(q.greek ? { greek: q.greek } : {}),", ""]], ["carried"]],
  ["the board forgets the name", "plan", [["({ name: \"board\", side, ticker: tickerOf(q) })", "({ name: \"board\", side })"]], ["carried"]],
  ["two topics are one question", "read", [["if (tops.length < 2 || range(a, b)", "if (true || range(a, b)"]], ["keyed"]],
  ["the second topic forgets the name", "read", [["return { ...c, given: from ? own(from) : null };", "return { ...c, given: null };"]], ["keyed"]],
  ["the first topic forgets the date", "read", [["if (when) for (const q of c.asks) if (!q.when", "if (false) for (const q of c.asks) if (!q.when"]], ["keyed"]],
  ["the second level is dropped", "read", [["if (two) eat(y); eatNeg();", "if (y) eat(y); eatNeg();"], ["...(two ? { also: y.v } : {})", ""]], ["keyed"]],
  ["low goes to the farthest measure", "read", [[".sort((p, q) => dist(p) - dist(q))[0];", ".sort((p, q) => dist(q) - dist(p))[0];"]], ["keyed"]],
  ["the date of a calendar question is dropped", "plan", [['reports: (q) => [{ name: "reports", days: 5, ...(q.sector ? { sector: q.sector } : {}), ...(q.time ? { time: q.time } : {}), ...whenOf(q) }]', 'reports: (q) => [{ name: "reports", days: 5 }]']], ["carried"], true],
  ["a contract is a name", "read", [["const steps = [hours, contract, ", "const steps = [hours, "]], ["keyed"]],
  ["a put is a call", "read", [['right === "C" ? "call" : "put")[0]', 'right === "C" ? "call" : "put")[0]'], ['return { num: c, strike: c.v, right: c.right };', 'return { num: c, strike: c.v, right: "C" };']], ["keyed"]],
  ["what is vanna draws SPY", "read", [["    const hit = keyOf(text), key", "    const hit = null, key"]], ["keyed"]],
  ["nothing says above for you", "read", [["      return { price: x.v, dir: turn(side) };", "      return { price: x.v, dir: turn(side) || \"above\" };"]], ["keyed", "carried"]],
  ["before its report is after it", "read", [['how: near ? "before" : null', 'how: null'], ['text: near ? "its report" : "after its report"', 'text: "after its report"']], ["keyed"]],
  ["never is not", "read", [['const never = negs.some((q) => q.text === "never");', "const never = false;"]], ["keyed"]],
  ["the row and the call part ways", "plan", [["{ move: q.move, dir: q.dir }", "{ move: Math.abs(q.move), dir: \"above\" }"]], ["carried"]],
  ["a sector is lost on the way", "plan", [["rank: (q) => [{ name: \"rank\", column: q.column, order: q.order, sector: q.sector || null,", "rank: (q) => [{ name: \"rank\", column: q.column, order: q.order, sector: null,"]], ["carried"]],
  ["the canonical sentence drops its date", "row", [['const at = (q, o = {}) => (q.when ? " " + whenSaid(q.when, o) : "");', 'const at = () => "";']], ["turned"]],
  ["pressing above keeps below", "row", [['if (q.price !== undefined) return mark(["above", "below"]', 'if (q.price !== undefined) return mark(["above", "above"]']], ["turned"], true],
  ["what the reader holds is told to a model", "say", [["\"Question: \" + unheld(question).slice(0, 400)", "\"Question: \" + String(question).slice(0, 400)"]], ["held"]],
  ["a digit passes the check", "say", [['  if (/\\d/.test(numbers)) return no("number", "a digit was written outside a place");\n', ""]], ["replies"]],
  ["a name beside another's figure passes", "say", [["if (near && near.t !== s.place.t) return no(", "if (false) return no("]], ["replies"]],
  ["a side is not compared", "say", [["if (own.place.side !== look.side) return no(", "if (false) return no("]], ["replies"]],
  ["advice passes", "say", [["  if (ADVICE.test(plain)) return no(", "  if (false) return no("]], ["replies"]],
  ["two names are not compared", "say", [["if (two[0].v > two[1].v !== rising) return no(", "if (false) return no("]], ["replies"]],
  ["a repeat passes", "say", [["if (told && used.every(", "if (false && used.every("]], ["replies"]],
  ["how the market is doing is its tide alone", "plan", [["{ name: \"compare\", tickers: INDEX_FUNDS.slice(), by: \"chg\", market: true }, ", ""]], ["led", "carried"]],
  ["what stands for the market is not said", "row", [["chip(\"by\", q.when && q.when.past ? \"SPY\" : \"SPY and QQQ\", \"assumed\"), ", ""]], ["keyed", "carried"]],
  ["the market's week so far is its last week", "read", [["if (q && today && q.when && !q.when.past) q.when = soFar(q.when, today);", ""]], ["spans"]],
  ["a word no figure owns passes", "say", [["(own.dates || []).includes(x.date) : vocabulary(own).has(x.w)) continue;", "(own.dates || []).includes(x.date) : true) continue;"]], ["replies"]],
  ["a figure is never named", "say", [["if (!between(k).some(told)) return no(", "if (false) return no("]], ["replies"]],
  ["another figure's date passes", "say", [["x.date ? (own.dates || []).includes(x.date) :", "x.date ? true :"]], ["replies"]],
  ["the expiry is the date of the price", "say", [["return EXPIRES.test(x.p) ? (own ? [own] : []) : told.filter((d) => d !== own);", "return own ? [own] : told;"]], ["replies"]],
  ["a second name with no figure passes", "say", [["  if (stray) return no(", "  if (false) return no("]], ["replies"]],
  ["a month asked of the tide begins today", "read", [["ahead(w) ? weekBefore(w, today) : w && today ? soFar(w, today) : w; };", "ahead(w) ? weekBefore(w, today) : w; };"]], ["spans"]],
  ["a tide of Friday is next Friday's", "read", [["ahead(w) ? weekBefore(w, today) : w && today", "w && today"]], ["keyed"]],
  ["a ranking on Friday loses its day", "read", [["|| today1() || ago1();", "|| today1();"]], ["keyed"]],
  ["Monday's gainers are last Monday's", "read-when", [["|| (last ? 7 : 0)) * DAY)", "|| 7) * DAY)"]], ["keyed"]],
  ["the best sector is ranked by premium", "read", [["{ sector: true, by: byPrice }) : () => false, sectorFlow", "{ sector: true }) : () => false, sectorFlow"]], ["keyed"]],
  ["the ranking by price does not reach the call", "plan", [["...(q.by ? { by: q.by, order: q.order } : {}), ...whenOf(q) }],\n  define", "...whenOf(q) }],\n  define"]], ["carried"]],
  ["a close gone by is answered with a chance", "read", [["whens.every((x) => x.when.past)) return false;", "false) return false;"]], ["keyed"]],
  ["a day three weeks ago is next year's", "read", [["back = once ? { ...once, when: yearBefore(once.when, today) } : today", "back = today"]], ["keyed"]],
  ["two weeks run to the end of the third", "read", [["/^(?:session|day|week)$/.test(w.when.unit) ?", "/^session$/.test(w.when.unit) ?"]], ["keyed"]],
  ["thirty days are thirty sessions", "read", [["!(w.when.unit === \"day\" && w.when.n > 5) && ", ""]], ["keyed"]],
  ["a date ahead is last year's", "read", [["- Date.parse(today) > 240 * 864e5", "- Date.parse(today) > 0"]], ["keyed"]],
  ["the best stocks to buy are answered", "read", [["&& !range(a, b).some((k) => WISHED.test(word(k)))", ""]], ["keyed"]],
  ["the worst names are not a ranking", "read", [["asked = crowd || is(\"moved\")", "asked = is(\"moved\")"]], ["keyed"]],
  ["flow expiring today is struck", "read", [["due = dte || range(a, b)", "due = range(a, b)"], ["const seen = dte ? {", "const seen = false ? {"], ["    if (dte) eat(dte);\n", ""]], ["keyed"]],
  ["any wall stands for the level asked", "say", [["    if (level && (asked && asked.v === level.v ||", "    if (level && (true ||"]], ["replies"]],
  ["the skew turned round passes", "say", [["if (put < 0 || call < put) return no(", "if (false) return no("]], ["replies"]],

];
let caught = 0;
for (const [label, file, transforms, must] of PLANTS) {
  const M = await load(file, transforms), hits = must.filter((name) => { try { return BATTERIES[name](M).length > 0; } catch { return true; } });
  assert.ok(hits.length > 0, "PLANTED: \u201c" + label + "\u201d passes " + must.join(" and "));
  caught++;
}
console.log("\u2713 flows-ask-read: " + QUESTIONS.length + " questions read as written, " + honest + " edits of the row that read back, 2,400 sentences of a grammar, " + WORDS.length + " listings named after common words that take nothing over, " + REFUSED.length + " replies refused and " + ACCEPTED.length + " printed, and " + caught + " planted wrong builds that fail (" + ((Date.now() - at) / 1000).toFixed(1) + " s; " + Object.entries(counts).map(([k, v]) => k + " " + v).join(", ") + ")");
