import assert from "node:assert/strict";
import * as LEAF from "../shared/flows-day-story.js";
import { nextSession, previousSession } from "../shared/flows-calendar.js";
import { guardText } from "../shared/flows-ask.js";
import { LEXICON } from "../shared/flows-fall-note.js";
import { loadMutated } from "./truth/mutants.mjs";
import { nightlyEmit, emitRead } from "./lib/nightly-emit.mjs";

let checks = 0;
const ok = (c, m) => { assert.ok(c, m); checks++; };
const eq = (a, b, m) => { assert.equal(a, b, m); checks++; };

const DAY = "2026-12-08";
const NEXT = "2026-12-09";
const DAYS = (() => { const out = [DAY]; while (out.length < 200) out.unshift(previousSession(out[0])); return out; })();
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const said = (d) => MONTHS[Number(d.slice(5, 7)) - 1] + " " + Number(d.slice(8));

function tide({ last = 0.03, jump = 30, jumpBy = 0.05, net = 5e7, nets = null, share = 0.8, symbol = "NDX", days = DAYS, drop = null } = {}) {
  let close = 100;
  const rows = days.map((d, j) => {
    const back = days.length - 1 - j;
    if (j > 0) close *= Math.exp(back === 0 ? last : back === jump ? jumpBy : [0.01, -0.01, 0][j % 3]);
    const n = back === 0 ? net : nets ? nets(back) : ((j % 20) - 9.5) * 1e7;
    return [d, n > 0 ? n : 0, n > 0 ? 0 : -n, n, close, close];
  });
  return { v: 1, status: "ok", sessionDate: DAY, index: { symbol, label: "x" }, cols: ["d", "netCall", "netPut", "net", "close", "open"], days: drop === null ? rows : rows.filter((_, j) => days.length - 1 - j !== drop),
    followDay: { sameSign: { share } } };
}

const SECTORS = ["Technology", "Financial Services", "Energy"];
function universe({ n = 240, up = 180, move = 0.01, iv = 0.3, ivBefore = 0.32, ivUp = 0, chg = null, cap = () => 5e9, sig = () => 0.01, ed = () => null, rd = () => null, rdMax = {}, sector = (i) => i % 3, day = DAY, t = (i) => "SYU" + (100 + i) } = {}) {
  const idx = [...Array(n).keys()];
  return { v: 1, status: "ok", sessionDate: day, hz: 21, t: idx.map(t), sectors: SECTORS, sec: idx.map(sector), edUnstated: {}, edUnstatedThrough: 21, rdBasis: { unstated: rdMax },
    units: { chg: ["fraction", 10000], mcap: ["usd", 1e-8], iv30: ["vol", 1000], iv30p: ["vol", 1000], sig: ["fraction", 100000], ed: ["sessions", 1], rd: ["sessions", 1] },
    cols: { chg: idx.map((i) => Math.round(10000 * (chg ? chg(i) : i < up ? move : -move))), mcap: idx.map((i) => { const c = cap(i); return c === null ? null : Math.round(c * 1e-8); }),
      iv30: idx.map((i) => Math.round(1000 * (i < ivUp ? ivBefore + (ivBefore - iv) : iv))), iv30p: idx.map(() => Math.round(1000 * ivBefore)), sig: idx.map((i) => Math.round(100000 * sig(i))), ed: idx.map(ed), rd: idx.map(rd) } };
}

const regime = (nets, extra = {}) => ({ v: 1, sessionDate: DAY, sectors: { status: "ok", rows: nets.map(([sector, ncp, npp]) => ({ sector, status: "ok", sameSession: true, ncp, npp, ...extra })) } });
const release = (tag, event, day = NEXT, hhmm = "13:30") => ({ at: day + "T" + hhmm + ":00.000Z", day, event, type: "report", tag });
const events = ({ macro = [], tonight = [], pre = [], after = [], reaction = null, day = DAY } = {}) => ({ v: 1, sessionDate: day, macro: { status: "ok", rows: macro },
  earningsCalendar: { status: "ok", tonight: { rows: tonight }, sessions: [{ date: NEXT, premarket: { rows: pre }, afterhours: { rows: after } }], reaction } });
const report = (t, em, mcap) => ({ t, d: NEXT, em, mcap });

const BASE = Object.freeze({ tide: tide(), universe: universe(), regime: regime([["Technology", 1e6, 0], ["Energy", 1e6, 0], ["Financial Services", 1e6, 0]]), events: events() });

export function battery(M) {
  const bad = [];
  const want = (name, got, exp) => { if (JSON.stringify(got) !== JSON.stringify(exp)) bad.push(name + ": " + JSON.stringify(got) + " for " + JSON.stringify(exp)); };
  const text = (over = {}, day = DAY) => { const b = M.dayBrief({ ...BASE, ...over }, day); return b && b.text; };
  const has = (name, over, part) => { const t = text(over); if (typeof t !== "string" || !t.includes(part)) bad.push(name + ": " + JSON.stringify(t) + " lacks " + JSON.stringify(part)); };
  const lacks = (name, over, part) => { const t = text(over); if (typeof t !== "string" || t.includes(part)) bad.push(name + ": " + JSON.stringify(t) + " holds " + JSON.stringify(part)); };

  want("a record rise, breadth and volatility", text(),
    "The Nasdaq 100 made its largest rise since " + said(DAYS[DAYS.length - 31]) + ". The Nasdaq 100 rose 3.0% on Tuesday, 2.0x its usual day, with 75% of stocks up and median implied volatility down 2.0 points.");
  want("a small rise needs no measure", text({ tide: tide({ last: 0.008 }), universe: universe({ up: 160 }) }),
    "The Nasdaq 100 rose 0.8% on Tuesday, with 67% of stocks up and median implied volatility down 2.0 points.");
  want("a broad rise is named", text({ tide: tide({ last: 0.008 }), universe: universe({ up: 170 }) }),
    "A broad rise. The Nasdaq 100 rose 0.8% on Tuesday, with 71% of stocks up and median implied volatility down 2.0 points.");
  want("a quiet close", text({ tide: tide({ last: 0.002 }), universe: universe({ up: 120, iv: 0.32 }) }), "A quiet close. The Nasdaq 100 closed Tuesday little changed.");
  want("most stocks against the index", text({ tide: tide({ last: 0.008 }), universe: universe({ up: 90, iv: 0.32 }) }),
    "The index rose, most stocks did not. The Nasdaq 100 rose 0.8% on Tuesday, though 63% of stocks fell.");
  want("volatility that rises with the index", text({ tide: tide({ last: 0.008 }), universe: universe({ up: 120, iv: 0.34 }) }),
    "Volatility rose with the index. The Nasdaq 100 rose 0.8% on Tuesday, with median implied volatility up 2.0 points.");

  want("a fall is a fall", text({ tide: tide({ last: -0.02, jump: 18, jumpBy: -0.021, net: -5e7 }), universe: universe({ up: 60, iv: 0.34 }) }),
    "The Nasdaq 100 made its largest fall since " + said(DAYS[DAYS.length - 19]) + ". The Nasdaq 100 fell 2.0% on Tuesday, with 75% of stocks down and median implied volatility up 2.0 points.");
  has("premium against a falling index, and stocks against it too", { tide: tide({ last: -0.02, jump: 18, jumpBy: -0.021 }) }, "Option premium went against the index. The Nasdaq 100 fell 2.0% on Tuesday, its largest fall since " + said(DAYS[DAYS.length - 19]) + ", though 75% of stocks rose and median implied volatility fell 2.0 points.");
  lacks("under fifteen sessions no date is given", { tide: tide({ last: -0.02, jump: 14, jumpBy: -0.021 }) }, "since");
  has("a move the held days never saw", { tide: tide({ last: 0.09 }) }, "its largest rise in 198 sessions");
  lacks("a move under one and a half usual days carries no multiple", { tide: tide({ last: 0.0222, jump: 5, jumpBy: 0.03 }) }, "usual day");
  has("and one past it does", { tide: tide({ last: 0.0223, jump: 5, jumpBy: 0.03 }) }, "rose 2.3% on Tuesday, 1.5x its usual day");
  has("two days across a session the ledger lacks are not one return", { tide: tide({ jump: 40, drop: 40 }) }, "The Nasdaq 100 made its largest rise in 196 sessions.");
  want("no figure for the session, no index", M.indexRead(tide({ days: DAYS.slice(0, -1) }), DAY), null);
  want("too few returns to call a day usual", M.indexRead(tide({ days: DAYS.slice(-61), jump: 7 }), DAY), null);
  want("sixty returns are enough", Boolean(M.indexRead(tide({ days: DAYS.slice(-62), jump: 7 }), DAY)), true);
  want("an index the house has no name for", M.indexRead(tide({ symbol: "XYZ" }), DAY), null);
  want("the fund stands for the index", M.indexRead(tide({ symbol: "QQQ" }), DAY).label, "Nasdaq 100");

  has("fifty-five in a hundred is a side", { tide: tide({ last: 0.008 }), universe: universe({ up: 132 }) }, "55% of stocks up");
  lacks("fifty-four is not", { tide: tide({ last: 0.008 }), universe: universe({ up: 131 }) }, "of stocks");
  lacks("under two hundred stocks there is no breadth", { universe: universe({ n: 199, up: 180 }) }, "of stocks");
  lacks("a fund is not a stock", { universe: universe({ n: 230, cap: (i) => (i < 31 ? null : 5e9) }) }, "of stocks");
  lacks("another session's names are not the day's", { universe: universe({ day: previousSession(DAY) }) }, "of stocks");
  has("without an index the stocks open", { tide: null }, "75% of stocks rose on Tuesday, with median implied volatility down 2.0 points.");
  want("with neither there is no brief", M.dayBrief({ ...BASE, tide: null, universe: null }, DAY), null);
  want("nor for a day that is not one", M.dayBrief(BASE, "2026-13-01"), null);

  has("half a point is a change", { universe: universe({ iv: 0.315 }) }, "median implied volatility down 0.5 points");
  lacks("under it is not", { universe: universe({ iv: 0.316 }) }, "volatility");
  lacks("a median the names do not share is not", { universe: universe({ ivUp: 85 }) }, "volatility");
  has("sixty-five in a hundred share it", { universe: universe({ ivUp: 84 }) }, "median implied volatility down 2.0 points");

  const edge = (net, nets) => ({ tide: tide({ last: 0.008, net, nets }), universe: universe({ up: 120, iv: 0.32 }) });
  want("the tide at its lowest", text(edge(-9.6e7, (b) => (b === 25 ? -9.7e7 : b === 70 ? -9.8e7 : (b % 2 ? 4e7 : -4e7)))),
    "Option premium closed at its lowest since " + said(DAYS[DAYS.length - 26]) + ". The Nasdaq 100 rose 0.8% on Tuesday. Net option premium closed at −$96.0M.");
  has("and at its highest in the days held", edge(9.9e7, () => 1e7), "Option premium closed at its highest in 199 sessions.");
  lacks("a low of a fortnight is not a record", edge(-9.6e7, (b) => (b === 14 ? -9.7e7 : b % 2 ? 4e7 : -4e7)), "since");
  has("premium against the index", edge(-5e7, (b) => (b % 2 ? 9e7 : -9e7) * (b % 3 ? 0.3 : 1)), "Option premium went against the index. The Nasdaq 100 rose 0.8% on Tuesday. Net option premium closed at −$50.0M, against the index; the two agree on 80% of days.");
  lacks("no news where the two seldom agree", { ...edge(-5e7, (b) => (b % 2 ? 9e7 : -9e7) * (b % 3 ? 0.3 : 1)), tide: tide({ last: 0.008, net: -5e7, nets: (b) => (b % 2 ? 9e7 : -9e7) * (b % 3 ? 0.3 : 1), share: 0.59 }) }, "against");
  lacks("a trickle is not against anything", edge(-1e6, (b) => (b % 2 ? 9e7 : -9e7)), "against");
  lacks("nor is premium that went with it", edge(5e7, (b) => (b % 2 ? 9e7 : -9e7) * (b % 3 ? 0.3 : 1)), "against");

  const tech = universe({ up: 240, move: 0.02, iv: 0.32 });
  want("a sector whose flow went the other way", text({ tide: tide({ last: 0.008 }), universe: tech, regime: regime([["Technology", -3e7, 1e7], ["Energy", 3e7, 0], ["Financial Services", 2e7, 0]]) }),
    "Technology's option flow went the other way. The Nasdaq 100 rose 0.8% on Tuesday, with 100% of stocks up. Technology carried 44% of the sectors' net premium, bearish, while its stocks rose 2.0%.");
  has("a plural sector owns with an apostrophe", { tide: tide({ last: 0.008 }), universe: tech, regime: regime([["Financial Services", -3e7, 1e7], ["Energy", 3e7, 0]]) }, "Financial Services' option flow went the other way.");
  has("a bullish one in a falling sector", { tide: tide({ last: -0.008 }), universe: universe({ up: 0, move: 0.02, iv: 0.32 }), regime: regime([["Energy", 4e7, 0], ["Technology", -3e7, 0]]) }, "Energy carried 57% of the sectors' net premium, bullish, while its stocks fell 2.0%.");
  lacks("a fifth of the premium is the least", { universe: tech, regime: regime([["Technology", -1.9e7, 0], ["Energy", 8.1e7, 0]]) }, "sectors'");
  has("and it is enough", { universe: tech, regime: regime([["Technology", -2e7, 0], ["Energy", 8e7, 0]]) }, "Technology carried 20% of the sectors' net premium");
  lacks("under one per cent the stocks did not move", { universe: universe({ up: 240, move: 0.0099 }), regime: regime([["Technology", -4e7, 0], ["Energy", 3e7, 0]]) }, "sectors'");
  lacks("another session's sectors are not the day's", { universe: tech, regime: regime([["Technology", -4e7, 0]], { sameSession: false }) }, "sectors'");
  has("a sector's move weighs its stocks by size", { universe: universe({ iv: 0.32, chg: (i) => (i % 3 === 0 && i !== 0 ? -0.01 : 0.03), cap: (i) => (i === 0 ? 2e12 : 5e9) }), regime: regime([["Technology", -4e7, 0], ["Energy", 3e7, 0]]) }, "while its stocks rose 2.3%");

  const jumper = (o = {}) => universe({ up: 120, iv: 0.32, chg: (i) => (i === 7 ? -0.12 : i % 2 ? 0.001 : -0.001), sig: (i) => (i === 7 ? 0.02 : 0.01), cap: (i) => (i === 7 ? 1e10 : 5e9), ...o });
  want("a large name that moved without a report", text({ tide: tide({ last: 0.008 }), universe: jumper() }),
    "SYU107 moved without a report. The Nasdaq 100 rose 0.8% on Tuesday. SYU107 fell 12.0% without an earnings report, 6.4x its usual day.");
  lacks("a small name is not market news", { universe: jumper({ cap: (i) => (i === 7 ? 9.9e9 : 5e9) }) }, "SYU107");
  lacks("a report explains it", { universe: jumper({ rd: (i) => (i === 7 ? 0 : null) }) }, "SYU107");
  lacks("so does one the session before", { universe: jumper({ rd: (i) => (i === 7 ? 1 : null) }) }, "SYU107");
  lacks("and one whose time is not stated", { universe: jumper({ rdMax: { SYU107: 1 } }) }, "SYU107");
  has("a report still ahead does not", { universe: jumper({ ed: (i) => (i === 7 ? 6 : null) }) }, "SYU107 fell 12.0%");
  lacks("under four usual days it is a move like others", { universe: jumper({ sig: (i) => (i === 7 ? 0.032 : 0.01) }) }, "SYU107");

  const reacted = (n, medianRatio, status = "ok") => ({ events: events({ reaction: { status, n, medianRatio } }), tide: tide({ last: 0.008 }), universe: universe({ up: 120, iv: 0.32 }) });
  want("reports that moved more than priced", text(reacted(9, 1.6)), "Reports moved more than options priced. The Nasdaq 100 rose 0.8% on Tuesday. 9 names reacted to reports and moved 1.6x what options priced at the median.");
  has("or less", reacted(9, 0.5), "Reports moved less than options priced.");
  lacks("four names are too few", reacted(4, 1.6), "reports");
  lacks("a ratio near one is what was priced", reacted(9, 1.24), "reports");
  lacks("a reaction that was not read is not told", reacted(9, 1.6, "unavailable"), "reports");

  const next = (o) => ({ events: events(o) });
  has("the next release, in this zone", next({ macro: [release("cpi", "CPI, Y/Y%")] }), "Next is CPI inflation, Wednesday at 16:30 TRT.");
  has("the weightier of two on one day", next({ macro: [release("claims", "Weekly Jobless Claims"), release("nfp", "Nonfarm Payrolls")] }), "Next is the jobs report, Wednesday at 16:30 TRT.");
  has("a late release is the next day here", next({ macro: [release("fomc", "FOMC Meeting Minutes", NEXT, "21:30")] }), "Next is the Fed minutes, Thursday at 00:30 TRT.");
  lacks("a speech is not a decision", next({ macro: [release("fomc", "Fed Chair Powell Speaks")] }), "Next is");
  lacks("spending is not inflation", next({ macro: [release("pce", "Personal Consumption Expenditures, M/M%")] }), "Next is");
  lacks("a release already out is not next", next({ macro: [release("cpi", "CPI, Y/Y%", DAY)] }), "Next is");
  lacks("nor one a fortnight away", next({ macro: [release("cpi", "CPI, Y/Y%", "2026-12-17")] }), "Next is");
  const lead = [report("SYR101", 0.061, 5e10), report("SYR102", 0.09, 2e10)];
  has("the reports before the next open", next({ tonight: lead, pre: [report("SYR103", 0.2, 3e9)] }), "SYR101 leads 3 reports before the next open, with ±6.1% priced.");
  has("one report stands alone", next({ pre: [report("SYR102", 0.09, 2e10)] }), "SYR102 reports before the next open, with ±9.0% priced.");
  lacks("small names alone are not told", next({ pre: [report("SYR103", 0.2, 9e9)] }), "before the next open");
  lacks("a report with no priced move does not lead", next({ pre: [report("SYR104", null, 9e10)] }), "before the next open");
  lacks("one after the next close is a day away", next({ after: lead }), "before the next open");
  has("tomorrow's release before tonight's reports", next({ macro: [release("cpi", "CPI, Y/Y%")], tonight: lead }), "Next is CPI inflation");
  has("tonight's reports before a release days out", next({ macro: [release("cpi", "CPI, Y/Y%", "2026-12-11")], tonight: lead }), "SYR101 leads 2 reports");
  lacks("a calendar of another session is not read", next({ day: previousSession(DAY), macro: [release("cpi", "CPI, Y/Y%")] }), "Next is");

  const two = { tide: tide({ last: 0.008 }), universe: jumper({ up: 240, chg: (i) => (i === 7 ? -0.12 : 0.02) }), regime: regime([["Technology", -4e7, 0], ["Energy", 3e7, 0]]), events: events({ reaction: { status: "ok", n: 9, medianRatio: 1.6 }, macro: [release("cpi", "CPI, Y/Y%")] }) };
  const pts = M.dayPoints(M.dayStory(two, DAY)).map((p) => p.id);
  want("the head, the market, two findings at most, and what is next", pts, ["head", "market", "sector", "mover", "release"]);
  want("the order does not hang on the rows' order", M.dayBrief({ ...two, tide: { ...two.tide, days: two.tide.days.slice().reverse() } }, DAY).text, M.dayBrief(two, DAY).text);

  const kept = M.storedDay({ v: 1, session: DAY, text: "The Nasdaq 100 rose 0.8% on Tuesday." });
  want("a stored brief is read back", kept, { session: DAY, text: "The Nasdaq 100 rose 0.8% on Tuesday." });
  for (const [name, story] of [["another version", { v: 2, session: DAY, text: "The Nasdaq 100 rose 0.8% on Tuesday." }], ["no session", { v: 1, session: "soon", text: "The Nasdaq 100 rose 0.8% on Tuesday." }],
    ["an unfilled slot", { v: 1, session: DAY, text: "The {{index}} rose 0.8% on Tuesday." }], ["markup", { v: 1, session: DAY, text: "The Nasdaq 100 <b>rose</b> on Tuesday." }],
    ["nothing said", { v: 1, session: DAY, text: "Up." }], ["too much said", { v: 1, session: DAY, text: "Up. ".repeat(200) }], ["no story", null]]) want("refused: " + name, M.storedDay(story), null);
  want("only the word on turns it on", [M.dayOn({ FLOWS_DAY_BRIEF: " On " }), M.dayOn({ FLOWS_DAY_BRIEF: "yes" }), M.dayOn({}), M.dayOn(null)], [true, false, false, false]);
  return bad;
}

assert.deepEqual(battery(LEAF), [], "THE DAY'S STORY, against the hand-worked world");
checks += 79;

{
  const slots = { day: "Tuesday", index: "Nasdaq 100", indexMove: "rose 0.8%", indexWay: "rose", indexKind: "rise", indexRatio: "2.0x", indexSince: "its largest rise since Oct 26", breadthShare: "75%", breadthWay: "rose", breadthDir: "up",
    volMove: "2.0 points", volWay: "fell", volDir: "down", tideNet: "+$5M", tideSince: "its lowest since Oct 26", agree: "80%", sector: "Technology", sectorOwn: "Technology's", sectorShare: "38%", sectorSide: "bearish", sectorMove: "rose 2.7%",
    mover: "SYU107", moverMove: "fell 12.0%", moverRatio: "6.4x", reactN: "9", reactRatio: "1.6x", release: "CPI inflation", releaseWhen: "Wednesday at 16:30 TRT", reportName: "SYR101", reportN: "3", reportMove: "±6.1%" };
  const all = [...Object.values(LEAF.DAY_SAYS), ...Object.values(LEAF.DAY_HEADS).map((h) => h + "."), ...["flat", "record", "large", "index", "stocks"].map((id) => LEAF.marketRaw({ market: [id, "breadth", "vol"], slots })), LEAF.marketRaw({ market: ["index", "against", "vol"], slots })];
  for (const raw of all) {
    const line = LEAF.fillDay(raw, slots);
    ok(!/[{}]/.test(line) && !/undefined|null|NaN/.test(line), "every frame fills: " + line);
    const bare = guardText(raw.replace(/\{\{[A-Za-z0-9]+\}\}/g, " "));
    for (const [why, re] of LEXICON) if (why !== "number-word") ok(!re.test(bare), "no " + why + " word in: " + raw);
    ok(!/\btape\b|\bvendor\b/i.test(raw), "no retired word in: " + raw);
    ok(line.split(/\s+/).length <= 26, "short: " + line);
  }
}

const PLANTS = [
  ["today's move measured against itself", [["steps.slice(0, -1).map((s) => s.r)", "steps.map((s) => s.r * 1.02)"]]],
  ["the spread without its scale", [["1.4826 * median(", "median("]]],
  ["a gap in the ledger read as one day", [[" && nextSession(a.d) === b.d", ""]]],
  ["a smaller move ends the search", [["wayOf(s.r) === way && Math.abs(s.r) >= Math.abs(last.r)", "wayOf(s.r) === way"]]],
  ["the other direction ends the search", [["(s) => wayOf(s.r) === way && Math.abs(s.r) >= Math.abs(last.r)", "(s) => Math.abs(s.r) >= Math.abs(last.r) - 0.0000001 || (wayOf(s.r) !== way && Math.abs(s.r) >= 0.01)"]]],
  ["a fund counted as a stock", [["!(cap > 0) || ", "false || "]]],
  ["names of another session", [["if (u.sessionDate !== session || !Array.isArray(u.t)) return null;", "if (!Array.isArray(u.t)) return null;"]]],
  ["rise and fall swapped in breadth", [["const up = stocks.filter((s) => s.chg > 0)", "const up = stocks.filter((s) => s.chg < 0)"]]],
  ["volatility before minus after", [["s.iv - s.ivBefore", "s.ivBefore - s.iv"]]],
  ["a volatility change few names share", [[" && share >= DAY_STORY.volShare", ""]]],
  ["net puts added to net calls", [["net: x.ncp - x.npp", "net: x.ncp + x.npp"]]],
  ["sectors of another session", [[" && x.sameSession === true", ""]]],
  ["a sector that agreed is told", [[" && wayOf(net) !== wayOf(move)", ""]]],
  ["every stock weighs the same", [["m.cap += s.cap; m.sum += s.cap * s.chg;", "m.cap += 1; m.sum += s.chg;"]]],
  ["a report does not explain a move", [["SET_APART[s.state]", "false"]]],
  ["a report ahead explains one", [["reaction: true, after: true, unstated: true", "reaction: true, after: true, unstated: true, ahead: true"]]],
  ["a simple return over a log scale", [["Math.abs(Math.log(1 + s.chg)) / s.sig", "Math.abs(s.chg) / s.sig"]]],
  ["a small name is market news", [["s.cap < DAY_STORY.moverCap || ", ""]]],
  ["the time of the release in another zone", [["Date.parse(release.at) + 3 * 3600000", "Date.parse(release.at)"]]],
  ["a speech called a decision", [["/^(?!.*minutes).*(?:rate decision|funds (?:target )?rate|FOMC (?:meeting|statement|announcement))/i", "/./"]]],
  ["the minutes called a decision", [["(?!.*minutes)", ""]]],
  ["the lighter of two releases", [["for (const [said, tag, re] of RELEASES) {", "for (const [said, tag, re] of RELEASES.slice().reverse()) {"]]],
  ["today's release is next", [["let d = nextSession(session); d &&", "let d = session; d &&"]]],
  ["reports after the next close", [["...list(obj(day && day.premarket).rows)]", "...list(obj(day && day.premarket).rows), ...list(obj(day && day.afterhours).rows)]"]]],
  ["the smallest name leads", [["b.mcap - a.mcap ||", "a.mcap - b.mcap ||"]]],
  ["the tide's rank counts itself", [["Math.abs(r.net) < Math.abs(net)).length / i", "Math.abs(r.net) <= Math.abs(net) + 1e8).length / i"]]],
  ["a tide that agrees called against", [["wayOf(net) !== index.way && size", "size"]]],
  ["the low called the high", [["below <= DAY_STORY.tideEdge ? \"low\"", "below <= DAY_STORY.tideEdge ? \"high\""]]],
  ["the record said twice", [["first === \"record\" && head === \"record\"", "false"]]],
  ["the weakest finding first", [["found.sort((a, b) => b.weight - a.weight", "found.sort((a, b) => a.weight - b.weight"]]],
  ["every finding told", [["|| f.weight >= DAY_STORY.second", "|| true"], [".slice(0, 2).forEach", ".forEach"]]],
  ["an unfilled slot kept", [["!/[{}<>]/.test(text)", "true"]]],
  ["any value turns it on", [["=== \"on\"", "!== \"\""]]],
];
for (const [title, transforms] of PLANTS) {
  const M = await loadMutated("shared/flows-day-story.js", transforms);
  let got;
  try { got = battery(M); } catch (error) { got = ["threw " + error.message]; }
  ok(got.length > 0 && !got[0].startsWith("threw"), "PLANTED: " + title + " must fail the battery: " + got[0]);
}

{
  const dir = nightlyEmit();
  const brief = emitRead(dir, "brief");
  const own = LEAF.dayBrief({ tide: emitRead(dir, "tide-daily"), universe: emitRead(dir, "universe"), regime: emitRead(dir, "regime"), events: emitRead(dir, "events") }, brief.sessionDate);
  if (own) assert.deepEqual(brief.story, own, "THE NIGHTLY WRITES the leaf's story of its own payloads into the brief");
  else eq("story" in brief, false, "the dry run has no index and no breadth, so the brief carries no story");
  checks++;
}

{
  const H = await import("./dossier-harness.mjs");
  const F = await import("./dossier-fixtures.mjs");
  let restoreClock = H.shiftClock();
  const setNow = (iso) => { restoreClock(); restoreClock = H.shiftClock(iso); };
  const story = { v: 1, session: F.SESSION, market: ["index"], found: [], ahead: [], odd: false, slots: {}, text: "A quiet close. The Nasdaq 100 closed Friday little changed." };
  const fact = { id: "t/tilt", topic: ["today", "lean"], source: "brief", at: "2026-10-02T00:10:00.000Z", say: "44 names lean bullish and 53 lean bearish out of 100 scored.", n: { bullish: 44, bearish: 53, scored: 100 } };
  const brief = (over) => ({ v: 1, generatedAt: fact.at, sessionDate: F.SESSION, facts: [fact], silences: { pending: [], unreadable: [], quiet: [], unavailable: [] }, ...over });
  const f = H.fakeD1();
  F.seed(f, { live: false });
  const ai = { calls: 0, run: async () => { ai.calls++; return { response: fact.say, usage: { prompt_tokens: 100, completion_tokens: 20 } }; } };
  const worker = (await import("../worker.js?day=" + Date.now())).default;
  const board = () => f.db.prepare("SELECT text, llm, model, guard, fingerprint, generated_at FROM flows_ai_summary WHERE scope = 'board'").get();
  const fire = async (iso, env = {}) => {
    setNow(iso);
    const bg = [];
    await worker.scheduled({ cron: "15,45 * * * *", scheduledTime: Date.now() }, { DB: f.D1, AI: ai, FLOWS_ASK_MODEL: "@cf/zai-org/glm-4.7-flash", FLOWS_ASK_NEURONS: "5500,36400", FLOWS_DAY_BRIEF: "on", ...env }, { waitUntil: (p) => bg.push(Promise.resolve(p).catch(() => {})) });
    await Promise.all(bg);
  };
  f.put("brief", brief({ story }), Date.parse(fact.at));
  await fire("2026-10-02T00:15:00.000Z");
  const b1 = board();
  ok(b1.text === story.text && b1.llm === 0 && b1.model === null && b1.guard === null && ai.calls === 0, "THE WORKER SERVES THE STORY as the board summary and asks no model: " + JSON.stringify(b1));
  await fire("2026-10-02T00:45:00.000Z");
  eq(board().generated_at, b1.generated_at, "the same story is written once");
  f.put("brief", brief({ story: { ...story, text: "A broad rise. The Nasdaq 100 rose 1.0% on Friday." } }), Date.parse("2026-10-02T00:50:00.000Z"));
  await fire("2026-10-02T01:15:00.000Z");
  eq(board().text, "A broad rise. The Nasdaq 100 rose 1.0% on Friday.", "a new one replaces it");
  f.put("brief", brief({ story: { ...story, text: "The {{index}} rose 1.0% on Friday, unfilled." } }), Date.parse("2026-10-02T01:20:00.000Z"));
  await fire("2026-10-02T01:45:00.000Z");
  ok(board().text === fact.say && ai.calls === 1, "a story that cannot be read leaves the older summary to its own path");
  f.put("brief", brief({ story }), Date.parse("2026-10-02T01:50:00.000Z"));
  await fire("2026-10-02T02:15:00.000Z", { FLOWS_DAY_BRIEF: "off" });
  ok(board().text !== story.text, "switched off, the story is not served");
  restoreClock();
}

console.log(`✓ flows-day-story: ${checks} checks, ${PLANTS.length} planted wrong builds each failed — the Neuron's market brief: the index in its own usual days, breadth, volatility, the tide against its year, a sector whose flow went the other way, a large name that moved without a report, reports against what was priced and what is next, each threshold from both sides, in short sentences no model can change`);
