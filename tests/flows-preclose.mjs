import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import * as LEAF from "../shared/flows-preclose.js";
import * as LEG from "../scripts/flows-legs/preclose.mjs";
import * as SECTION from "../scripts/flows-nightly/sections/preclose.mjs";
import { INDEX_TICKERS } from "../scripts/flows-legs/universe.mjs";
import { dossierRoster } from "../scripts/flows-legs/index-dossier.mjs";
import { FOCUS_FUNDS } from "../shared/flows-focus.js";
import * as STORE from "../server/store.js";
import * as DOOR from "../shared/flows-door.js";
import { CHAIN_MAX_PAGES, CHAIN_PAGE_SIZE } from "../shared/flows-chain.js";
import { isTradingDay } from "../shared/flows-freshness.js";
import { BUDGETS } from "../shared/flows-vendor-ops.js";
import { productOf, PAYLOAD_CAP_BYTES } from "../shared/flows-products.js";
import { validate } from "../shared/flows-contracts.js";
import { smileGate } from "../shared/flows-gate.js";
import { STAGES, ISOLATION } from "../scripts/flows-nightly/stages.mjs";
import { WRITE_BATCH } from "../scripts/flows-nightly/store.mjs";
import { FAKE_PRECLOSE, fakePreclose } from "../scripts/flows-nightly/fixtures.mjs";
import { loadMutated, ROOT } from "./truth/mutants.mjs";
import * as LIVE from "../shared/flows-live-worker.js";
import { fakeD1 } from "./lib/d1-fake.mjs";

let checks = 0;
let said = 0;
const ok = (c, m) => { assert.ok(c, m); checks++; };
const eq = (a, b, m) => { assert.deepEqual(a, b, m); checks++; };
const read = (rel) => readFileSync(path.join(ROOT, rel), "utf8");

const DAY = "2026-12-07";
const CLOSE = Date.parse("2026-12-07T21:00:00Z");
const START = CLOSE - 22 * 60000;
const END = CLOSE - 2 * 60000;
const MIN = 60000;

const sym = (t, i, cp = "C") => `${t}261218${cp}${String(50000 + i * 500).padStart(8, "0")}`;
const chainRows = (t, n, { from = 0, bid = 1, ask = 1.1 } = {}) => Array.from({ length: n }, (_, i) => ({
  option_symbol: sym(t, from + i), nbbo_bid: bid.toFixed(2), nbbo_ask: ask.toFixed(2), open_interest: "500", implied_volatility: "0.31",
}));
const bodyOf = (L, o = {}) => L.snapBody({ ticker: "SYX001", sessionDate: DAY, at: CLOSE - 15 * MIN, px: 50, rows: chainRows("SYX001", 12), ...o });

function leafBattery(L) {
  const out = [];
  const say = (c, m) => { said++; if (!c) out.push(m); };
  const P = L.PRECLOSE;

  const w = L.precloseWindow(DAY);
  say(w && w.closeMs === CLOSE && w.startMs === START && w.endMs === END, "a December session's window is 20:38 to 20:58 UTC, 22 and 2 minutes before the 21:00 UTC close");
  const summer = L.precloseWindow("2026-08-24");
  say(summer && summer.startMs === Date.parse("2026-08-24T19:38:00Z") && summer.endMs === Date.parse("2026-08-24T19:58:00Z"), "under daylight time it is 19:38 to 19:58 UTC");
  const half = L.precloseWindow("2026-11-27");
  say(half && half.closeMs === Date.parse("2026-11-27T18:00:00Z") && half.startMs === Date.parse("2026-11-27T17:38:00Z"), "an early close moves the window with the close");
  say(L.precloseWindow("2026-12-25") === null && L.precloseWindow("2026-12-05") === null && L.precloseWindow(null) === null && L.precloseWindow("soon") === null, "a holiday, a Saturday and no date have no window");

  const act = (ms) => L.precloseAction(ms);
  say(act(START).act === "read" && act(END - 1).act === "read", "inside the window the reader reads");
  say(act(START - 1).act === "wait" && act(START - 1).waitMs === 1, "a millisecond before it the reader waits that millisecond");
  say(act(END).act === "leave" && act(END).why === "the window has passed" && act(CLOSE + MIN).act === "leave", "at the guard and after it the reader leaves");
  say(act(START - P.EARLY_MIN * MIN).act === "wait" && act(START - P.EARLY_MIN * MIN - 1).act === "leave" && act(START - P.EARLY_MIN * MIN - 1).why === "too early", "a start within the early bound waits, one a millisecond earlier leaves");
  say(act(START - 60 * MIN).act === "wait" && act(START - 60 * MIN).waitMs === 60 * MIN, "an hour early is a wait of an hour, never a read");
  say(act(Date.parse("2026-12-25T20:40:00Z")).act === "leave" && act(Date.parse("2026-12-25T20:40:00Z")).why === "no session today", "a holiday is left");
  say(act(Date.parse("2026-12-05T20:40:00Z")).act === "leave" && act(NaN).act === "leave", "so are a Saturday and a clock that cannot be read");
  say(act(START).day === DAY && act(START).endMs === END, "the action carries the session and the window's end");

  say(L.precloseMode(undefined) === "shadow" && L.precloseMode("") === "shadow" && L.precloseMode("shadow") === "shadow" && L.precloseMode("on") === "shadow" && L.precloseMode("card") === "shadow", "unset, shadow and any other word run the comparison");
  say(L.precloseMode("off") === "off" && L.precloseMode(" OFF ") === "off", "and only off turns it off");
  say(L.precloseMode("cards") === "cards" && L.precloseMode(" CARDS ") === "cards", "THE WORD cards PRICES THE CARDS ON THE QUOTES READ BEFORE THE CLOSE, and only that word");
  say(JSON.stringify(P.MODES) === JSON.stringify(["off", "shadow", "cards"]) && JSON.stringify(P.NIGHT_WHY) === JSON.stringify(["absent", "unusable", "thin", "unpriced", "none"]), "the modes and the reasons a card stands on the night's quotes are named once");

  const stampAt = (o) => L.precloseStamp({ at: new Date(CLOSE - 15 * MIN).toISOString(), px: 50.25, closeMs: CLOSE, ...o });
  const st = stampAt({});
  say(!!st && st.basis === "preclose" && st.at === new Date(CLOSE - 15 * MIN).toISOString() && st.px === 50.25 && st.before === 15 && Object.keys(st).length === 4, "a stamp names its basis, its read time, the spot it was read against and how many minutes before the close");
  say(stampAt({ at: CLOSE - 15 * MIN })?.at === st?.at && stampAt({ at: CLOSE - 15 * MIN - 20000 })?.before === 15 && stampAt({ at: CLOSE - 15 * MIN - 40000 })?.before === 16, "a read time in milliseconds is the same stamp, and the minutes are rounded");
  say(stampAt({ at: new Date(CLOSE).toISOString() }) === null && stampAt({ at: CLOSE + MIN }) === null, "A READ AT OR AFTER THE CLOSE IS NO PRE-CLOSE STAMP");
  say(stampAt({ at: CLOSE - P.MAX_AGE_MIN * MIN }) !== null && stampAt({ at: CLOSE - P.MAX_AGE_MIN * MIN - 1 }) === null, "one older than the usable age is none either");
  say(stampAt({ px: null }) === null && stampAt({ px: 0 }) === null && stampAt({ px: "abc" }) === null && stampAt({ px: "50.25" })?.px === 50.25, "NOR ONE WITH NO SPOT: quotes are never stamped against a price of another time");
  say(stampAt({ at: "soon" }) === null && stampAt({ at: null }) === null && stampAt({ closeMs: NaN }) === null && L.precloseStamp() === null, "an unreadable time or close is none");
  say(JSON.stringify(L.nightStamp("thin")) === JSON.stringify({ basis: "night", why: "thin" }) && L.nightStamp("weird").why === "absent" && L.nightStamp(undefined).why === "absent", "a night stamp keeps a named reason and calls any other one absent");

  const night = { spot: 100, ideas: ["S1"], structures: [] }, pre = { spot: 99.5, ideas: ["S2"], structures: [] };
  const frozenNight = JSON.stringify(night), frozenPre = JSON.stringify(pre);
  for (const mode of ["shadow", "off"]) {
    const kept = L.pickEngine({ mode, night, pre, stamp: st, why: "thin" });
    say(kept.block === night && kept.basis === "night" && !("quotes" in (kept.block || {})), `IN ${mode.toUpperCase()} MODE THE CARD STANDS ON THE NIGHT'S BLOCK, UNSTAMPED, whatever was read before the close`);
  }
  const chose = L.pickEngine({ mode: "cards", night, pre, stamp: st, why: "thin" });
  say(chose.basis === "preclose" && chose.block?.spot === 99.5 && chose.block?.ideas?.[0] === "S2" && JSON.stringify(chose.block?.quotes) === JSON.stringify(st), "in cards mode a priced snapshot with its stamp is the card's block");
  say(JSON.stringify(night) === frozenNight && JSON.stringify(pre) === frozenPre && chose.block !== pre, "as a copy: neither block is written to");
  const fell = L.pickEngine({ mode: "cards", night, pre, stamp: null, why: "unusable" });
  say(fell.basis === "night" && fell.block?.spot === 100 && JSON.stringify(fell.block?.quotes) === JSON.stringify({ basis: "night", why: "unusable" }), "with no stamp it is the night's block, stamped with the reason");
  const nopre = L.pickEngine({ mode: "cards", night, pre: null, stamp: st, why: "thin" });
  say(nopre.basis === "night" && nopre.block?.quotes?.why === "thin", "a stamp with no priced block is the night's block too");
  say(L.pickEngine({ mode: "cards", night: null, pre: null, stamp: st }).block === null && L.pickEngine({ mode: "cards", night: null, pre: null }).basis === null && L.pickEngine({ mode: "shadow", night: null, pre }).block === null, "and no block at all is no block, never the other mode's");
  say(L.pickEngine({ mode: "cards", night, pre: [], stamp: st }).basis === "night" && L.pickEngine({ mode: "cards", night, pre: "x", stamp: st }).basis === "night", "a block that is not an object is not one");
  const tallied = L.emptyCards();
  for (const picked of [chose, fell, nopre, L.pickEngine({ mode: "cards", night, why: "thin" }), L.pickEngine({ mode: "cards" })]) L.countCard(tallied, picked);
  say(tallied.preclose === 1 && tallied.night === 3 && tallied.why.unusable === 1 && tallied.why.thin === 2 && tallied.why.absent === 0, "the cards are counted by basis and the night's by reason");
  say(L.countCard(null, chose) === null && L.countCard(L.emptyCards(), null).night === 0, "a missing count or choice counts nothing");
  say(L.quotesKey("SYX001") === "quotes:SYX001" && L.QUOTES_KIND === "quotes", "the key is quotes:<ticker>");

  const mixed = [
    { option_symbol: "SYX001261218C00052000", nbbo_bid: "1.00", nbbo_ask: "1.10" },
    { option_symbol: "syx001261218c00051000 ", nbbo_bid: 0.5, nbbo_ask: 0.6 },
    { option_symbol: "SYX001261218C00053000", nbbo_bid: "0", nbbo_ask: "0.05" },
    { option_symbol: "SYX001261218C00054000", nbbo_bid: "1.20", nbbo_ask: "1.10" },
    { option_symbol: "SYX001261218C00055000", nbbo_bid: "-1", nbbo_ask: "1.10" },
    { option_symbol: "SYX001261218C00056000", nbbo_bid: "1.00", nbbo_ask: "0" },
    { option_symbol: "SYX001261218C00057000", nbbo_bid: "", nbbo_ask: "1.10" },
    { option_symbol: "SYX001261218C00052000", nbbo_bid: "9.00", nbbo_ask: "9.10" },
    { nbbo_bid: "1.00", nbbo_ask: "1.10" }, null, "row",
  ];
  const snap = L.snapQuotes(mixed);
  say(JSON.stringify(snap.q) === JSON.stringify([["SYX001261218C00051000", 0.5, 0.6], ["SYX001261218C00052000", 1, 1.1], ["SYX001261218C00053000", 0, 0.05]]),
    "a snapshot keeps each contract once as symbol, bid, ask in symbol order: a one-sided quote stays, a crossed, negative, askless, unread or unnamed one does not");
  say(snap.twoSided === 2, "and counts the two-sided ones");
  say(JSON.stringify(L.snapQuotes(mixed.slice().reverse()).q.map((r) => r[0])) === JSON.stringify(snap.q.map((r) => r[0])), "the order does not follow the feed's page order");
  say(L.snapQuotes(chainRows("SYX001", P.MAX_ROWS + 100)).q.length === P.MAX_ROWS, "a snapshot holds at most three pages of contracts");
  say(L.snapQuotes(null).q.length === 0 && L.snapQuotes("rows").twoSided === 0, "no rows is an empty snapshot");

  const body = bodyOf(L);
  say(body.v === 1 && body.ticker === "SYX001" && body.sessionDate === DAY && body.generatedAt === new Date(CLOSE - 15 * MIN).toISOString() && body.px === 50 && body.n === 12 && body.twoSided === 12 && body.q.length === 12 && !("fixture" in body),
    "the body names its version, name, session, read time, spot and quotes, and carries no fixture mark of its own");
  say(bodyOf(L, { fixture: true }).fixture === true, "a fixture run marks its bodies");
  say(bodyOf(L, { px: 0 }).px === null && bodyOf(L, { px: "abc" }).px === null && bodyOf(L, { px: "51.5" }).px === 51.5, "a spot that is not a positive number is absent, never zero");

  const use = (b, o = {}) => L.usableSnap(b, { ticker: "SYX001", sessionDate: DAY, closeMs: CLOSE, ...o });
  say(use(body).ok === true && use(body).at === CLOSE - 15 * MIN, "a body read fifteen minutes before the close is usable");
  say(use(null).why === "absent" && use([]).why === "absent" && use("x").why === "absent", "nothing stored is absent");
  say(use({ ...body, v: 2 }).why === "version", "another version is refused");
  say(use({ ...body, ticker: "SYX002" }).why === "ticker", "another name's body is refused");
  say(use({ ...body, sessionDate: "2026-12-04" }).why === "session", "A BODY OF ANOTHER SESSION IS REFUSED: a failed day never reuses the day before");
  say(use({ ...body, fixture: true }).why === "fixture" && use({ ...body, fixture: true }, { allowFixture: true }).ok === true, "a fixture body is refused outside a dry run");
  say(use({ ...body, generatedAt: "soon" }).why === "time" && use({ ...body, generatedAt: undefined }).why === "time" && use(body, { closeMs: NaN }).why === "time", "an unreadable read time or close is refused");
  say(use({ ...body, generatedAt: new Date(CLOSE).toISOString() }).why === "after-close" && use({ ...body, generatedAt: new Date(CLOSE - 1).toISOString() }).ok === true, "A BODY READ AT OR AFTER THE CLOSE IS REFUSED, one a millisecond before it is not");
  say(use({ ...body, generatedAt: new Date(CLOSE - P.MAX_AGE_MIN * MIN).toISOString() }).ok === true && use({ ...body, generatedAt: new Date(CLOSE - P.MAX_AGE_MIN * MIN - 1).toISOString() }).why === "too-early", "one older than the age bound is refused");
  say(use({ ...body, px: null }).why === "no-spot" && use({ ...body, px: 0 }).why === "no-spot", "A BODY WITH NO SPOT IS REFUSED: quotes are never priced against a spot read at another time");
  say(use({ ...body, q: [] }).why === "empty" && use({ ...body, q: null }).why === "empty", "an empty body is refused");

  const late = [
    { option_symbol: sym("SYX001", 0), nbbo_bid: "0.80", nbbo_ask: "1.40", open_interest: "500", implied_volatility: "0.31" },
    { option_symbol: sym("SYX001", 1), nbbo_bid: "0.70", nbbo_ask: "1.30", open_interest: "400" },
    { option_symbol: sym("SYX001", 2), nbbo_bid: "0.60", nbbo_ask: "1.20", open_interest: "300" },
    { option_symbol: sym("SYX001", 3), nbbo_bid: "0.00", nbbo_ask: "0.00", open_interest: "200" },
  ];
  const frozen = JSON.stringify(late);
  const laid = L.overlayQuotes(late, { q: [[sym("SYX001", 0), 1.05, 1.1], [sym("SYX001", 2), 0.85, 0.9], [sym("SYX001", 9), 5, 5.1]] });
  say(laid.rows.length === 4 && laid.rows[0].nbbo_bid === 1.05 && laid.rows[0].nbbo_ask === 1.1 && laid.rows[2].nbbo_bid === 0.85, "a matched contract takes the earlier quote");
  say(laid.rows[1].nbbo_bid === null && laid.rows[1].nbbo_ask === null && laid.rows[3].nbbo_bid === null, "AN UNMATCHED CONTRACT IS LEFT UNQUOTED: quotes of two times are never mixed in one name");
  say(laid.rows[0].open_interest === "500" && laid.rows[0].implied_volatility === "0.31" && laid.rows[1].open_interest === "400", "every other field stays as the nightly read it");
  say(JSON.stringify(late) === frozen, "and the nightly's own rows are not written to");
  say(laid.matched === 2 && laid.quoted === 3 && laid.held === 3 && Math.abs(laid.share - 2 / 3) < 1e-12 && laid.usable === true, "two of three quoted contracts matched is usable");
  const thin = L.overlayQuotes(late, { q: [[sym("SYX001", 0), 1.05, 1.1]] });
  say(thin.matched === 1 && thin.usable === false, "one of three is under the share line and is not used");
  const edge = L.overlayQuotes(late.slice(0, 2), { q: [[sym("SYX001", 0), 1.05, 1.1]] });
  say(edge.share === P.MIN_SHARE && edge.usable === true, "exactly the share line is used");
  say(L.overlayQuotes(late, { q: [] }).usable === false && L.overlayQuotes(late, null).usable === false && L.overlayQuotes(null, { q: [] }).rows.length === 0, "no match is never usable");

  const sound = { method: "svi", n: 20, rmseIvPts: 0.5, fitInSpread: 1, atmIv: 0.3, kq: [-0.19, 0.19], dk: 0.02, params: { a: 0.01, b: 0.1, rho: -0.4, m: 0, sigma: 0.1 } };
  const leg = (bid, ask, type = "C") => ({ type, bid, ask, oi: 5 });
  const block = {
    ideas: [{ id: "a" }],
    expiries: [{ smile: sound }, { smile: { method: "flat", n: 20, params: { sigma: 0.3 } } }, { smile: null }],
    structures: [
      { grade: 2, legs: [leg(1.0, 1.1), leg(1.0, 1.12), leg(0.4, 0.46), leg(0.4, 0.47), leg(0.1, 0.15), leg(0.1, 0.16)] },
      { grade: 0, legs: [leg(0, 0.05), leg(2, 1.9), leg(100, 100.5, "S"), null, leg(3, 3.1, "P")] },
      { grade: 1, legs: [] },
    ],
  };
  const tally = L.blockTally(L.emptyTally(), block);
  say(tally.names === 1 && tally.withIdeas === 1 && tally.structures === 3 && tally.graded === 2, "a block counts its name, whether it holds an idea, its structures and those graded 1 or better");
  say(tally.gate.sound === 1 && tally.gate.flat === 1 && tally.gate.none === 1 && tally.gate.sound === (smileGate(sound).state === "sound" ? 1 : 0), "its expiries by the gate's own state");
  say(tally.legs === 7, "ITS OPTION LEGS WITH A TWO-SIDED QUOTE: a one-sided, a crossed, a stock and a missing leg are not legs of the comparison");
  say(tally.legsPass === 4, "and those inside the spread line: 10% of the mid from one dollar, 15% from thirty cents, five cents below");
  say(JSON.stringify(tally.spread) === JSON.stringify([1, 1, 2, 1, 2, 0, 0]), "each leg lands in its spread bin");
  say(L.medianSpread(tally) === 0.15 && L.medianSpread(L.emptyTally()) === null, "the median spread is the bin that holds the middle leg, and absent with no leg");
  say(L.blockTally(L.emptyTally(), null).names === 0 && L.blockTally(L.emptyTally(), "x").names === 0, "no block counts nothing");
  const again = L.blockTally(tally, { ideas: [], expiries: [], structures: [] });
  say(again.names === 2 && again.withIdeas === 1, "tallies add up over names");
  const sum = L.precloseSummary({ mode: "shadow", sessionDate: DAY, names: { used: 3 }, post: L.emptyTally(), pre: tally });
  say(sum.v === 1 && sum.mode === "shadow" && sum.sessionDate === DAY && sum.names.used === 3 && sum.pre.legs === 7 && sum.post.legs === 0, "the run record holds both sets side by side");
  const counted = L.emptyCards(); counted.preclose = 4; counted.night = 2; counted.why.thin = 2;
  say(!("cards" in sum) && !("cards" in L.precloseSummary({ mode: "shadow", sessionDate: DAY, names: {}, post: L.emptyTally(), pre: L.emptyTally(), cards: counted })), "IN SHADOW MODE THE RUN RECORD CARRIES NO CARD COUNT: no card stood on the earlier quotes");
  const cardsSum = L.precloseSummary({ mode: "cards", sessionDate: DAY, names: {}, post: L.emptyTally(), pre: L.emptyTally(), cards: counted });
  say(!!cardsSum.cards && cardsSum.cards.preclose === 4 && cardsSum.cards.night === 2 && cardsSum.cards.why.thin === 2, "in cards mode it says how many cards stood on each set of quotes and why");
  counted.why.thin = 9;
  say(cardsSum.cards?.why?.thin === 2, "as a copy");
  say(JSON.stringify(L.orderNames({ today: ["SYX003", "SYX001", "bad name"], stored: ["SYX001", "SYX002", 7, "SYX002"] })) === JSON.stringify(["SYX003", "SYX001", "SYX002"]), "TODAY'S SCREENER NAMES ARE READ FIRST, then the stored universe's, each once and only tickers");
  say(JSON.stringify(L.orderNames({ today: null, stored: ["SYX002", "SYX001"] })) === JSON.stringify(["SYX002", "SYX001"]) && L.orderNames().length === 0, "with no screener read the stored universe is the list, as it stands");
  say(JSON.stringify(L.orderNames({ funds: ["SYX007", "SYX001"], today: ["SYX003", "SYX001"], stored: ["SYX002", "SYX007"] })) === JSON.stringify(["SYX007", "SYX001", "SYX003", "SYX002"]), "THE CARDED FUNDS COME BEFORE EVERY NAME, each once");
  {
    const rows = chainRows("SYX001", 12, { bid: 0.5, ask: 2 }), quotes = { bodies: new Map([["SYX001", bodyOf(L)], ["SYX004", { ...bodyOf(L), generatedAt: new Date(CLOSE + MIN).toISOString() }]]), whyOf: new Map([["SYX002", "absent"]]), closeMs: CLOSE };
    const seen = [], fit = (list, px) => { seen.push([Number(list[0].nbbo_bid), px]); return { prep: { n: seen.length } }; };
    const on = L.fundPrep({ ticker: "SYX001", rows, spot: 51, quotes, fit });
    say(on.stamp && on.stamp.basis === "preclose" && on.stamp.before === 15 && on.spot === 50 && on.why === null && on.matched === 12 && on.quoted === 12 && JSON.stringify(seen) === "[[1,50]]", "A FUND'S CARD IS FITTED ONCE, ON THE QUOTES AND THE SPOT READ BEFORE THE CLOSE");
    const night = (ticker, over = {}) => { seen.length = 0; const r = L.fundPrep({ ticker, rows, spot: 51, quotes, fit, ...over }); return { ...r, seen: JSON.stringify(seen) }; };
    const absent = night("SYX002"), none = night("SYX003", { quotes: null }), late = night("SYX004"), thin = night("SYX001", { rows: chainRows("SYX001", 40, { bid: 0.5, ask: 2 }) });
    say([absent, none, late, thin].every((r) => r.stamp === null && r.spot === 51 && r.seen === "[[0.5,51]]"), "WITH NONE IT CAN USE THE FUND STANDS ON THE NIGHT'S QUOTES AND ITS OWN CLOSE: none stored, none loaded, one stamped after the close, one that matches too few contracts");
    say(absent.why === "absent" && none.why === "none" && late.why === "unpriced" && thin.why === "thin", "and says which");
    const guarded = (args) => { try { return L.fundPrep(args); } catch { return undefined; } };
    let calls = 0;
    const picky = (list, px) => { calls++; if (px === 50) throw new Error("no slice"); return { prep: {} }; }, fell = guarded({ ticker: "SYX001", rows, spot: 51, quotes, fit: picky });
    say(calls === 2 && Boolean(fell) && fell.stamp === null && fell.why === "unpriced" && fell.spot === 51, "a fit that fails on the earlier quotes falls back to the night's");
    say(guarded({ ticker: "SYX001", rows, spot: 51, quotes, fit: () => null }) === null, "and one that fails on both is no fit");
  }
  say(JSON.stringify(L.orderNames({ funds: ["SYX007", "SYX001"], today: ["SYX003", "SYX001"], stored: ["SYX002", "SYX007"] })) === JSON.stringify(["SYX007", "SYX001", "SYX003", "SYX002"]), "THE CARDED FUNDS COME BEFORE EVERY NAME, each once");
  say(L.quotesPrevKey("SYX001") === "quotes-prev:SYX001" && L.QUOTES_PREV_KIND === "quotes-prev", "the kept copy's key is quotes-prev:<ticker>");
  sum.pre.spread[0] = 99; sum.pre.gate.sound = 99;
  say(tally.spread[0] === 1 && tally.gate.sound === 1, "as a copy");
  return out;
}

function world({ names, at = START + 1000, callMs = 200, script = {}, already = new Map(), universe = undefined, leak = false } = {}) {
  const w = { t: at, calls: [], published: [], retired: [], sleeps: [], logs: [] };
  const spec = (t) => ({ print: "r", printDay: null, px: 50, pages: [chainRows(t, 40)], oneBased: false, fail: null, failPage: null, ...(script[t] || {}) });
  w.deps = {
    now: () => w.t,
    sleep: async (ms) => { w.sleeps.push(ms); w.t += ms; },
    log: (line) => w.logs.push(line),
    readUniverse: async () => (universe !== undefined ? universe : { t: names.slice() }),
    listQuotes: async () => already,
    publish: async (key, body) => {
      if (leak) throw Object.assign(new Error("refused before the network"), { fixtureLeak: true });
      w.published.push({ key, body, at: w.t });
    },
    retire: async (key) => { w.retired.push(key); return { ok: !(script.retireRefused || []).includes(key), status: 200 }; },
    uw: async (route, params = {}) => {
      const ticker = route.split("/")[3];
      const s = spec(ticker);
      const state = route.endsWith("/stock-state");
      w.calls.push({ ticker, op: state ? "state" : "chain", page: params.page || 0, at: w.t, params });
      w.t += callMs;
      if (state) {
        if (s.fail === "state") throw Object.assign(new Error(route + " -> HTTP 503"), { status: 503 });
        return { close: s.px, market_time: s.print, tape_time: new Date(s.printDay ? Date.parse(s.printDay + "T20:40:00Z") : w.t).toISOString() };
      }
      if (s.fail === "chain") throw Object.assign(new Error(route + " -> HTTP 500"), { status: 500 });
      const page = params.page || 0;
      if (s.failPage !== null && page === s.failPage) throw new Error("page " + page + " failed");
      return s.pages[s.oneBased ? Math.max(0, page - 1) : page] || [];
    },
  };
  return w;
}

const FULL = [0, 1, 2, 3, 4, 5].map((p) => chainRows("SYX001", CHAIN_PAGE_SIZE, { from: p * CHAIN_PAGE_SIZE }));
const NAMES = ["SYX001", "SYX002", "SYX003", "SYX004", "SYX005"];

async function legBattery(M) {
  const out = [];
  const say = (c, m) => { said++; if (!c) out.push(m); };
  const run = async (w, extra = {}) => {
    try { return await M.runPrecloseRead({ ...w.deps, ...extra }); } catch (error) { return { status: "threw", error }; }
  };

  {
    const w = world({ names: NAMES });
    const r = await run(w);
    say(r.status === "read" && r.day === DAY && r.names === 5 && r.todo === 5 && r.written === 5 && r.done === true, "inside the window every name is read and written");
    say(w.calls.length === 10 && r.calls === 10, "at two feed calls a name with a one-page chain, each counted");
    say(NAMES.every((t) => w.calls.findIndex((c) => c.ticker === t && c.op === "state") < w.calls.findIndex((c) => c.ticker === t && c.op === "chain")), "the spot is read before the chain");
    say(w.calls.filter((c) => c.op === "chain").every((c) => c.params.exclude_zero_oi_chains === "true" && c.params.limit === CHAIN_PAGE_SIZE && !("page" in c.params)), "the chain is asked for as the nightly asks for it");
    say(w.published.length === 5 && w.published.every((p) => /^quotes:SYX00\d$/.test(p.key) && p.body.ticker === p.key.slice(7) && p.body.sessionDate === DAY && p.body.px === 50 && p.body.n === 40 && !("fixture" in p.body)), "each body is written under its own key with the session and the spot");
    say(w.published.every((p) => Date.parse(p.body.generatedAt) >= START && Date.parse(p.body.generatedAt) < END), "and stamped with the time of its own read, inside the window");
    say(r.contracts === 200 && r.twoSided === 200 && r.failed === 0 && r.late === 0 && r.noPrint === 0 && r.noQuotes === 0, "the counts add up");
    say(/5 of 5 name\(s\) written/.test(M.precloseSaid(r)) && /10 feed call\(s\)/.test(M.precloseSaid(r)), "the line says what was written and what it cost");
    const f = world({ names: NAMES.slice(0, 2) });
    await run(f, { fixture: true });
    say(f.published.length === 2 && f.published.every((p) => p.body.fixture === true), "a fixture run marks every body");
  }

  {
    const w = world({ names: NAMES });
    const r = await run(w, { readToday: async () => ["SYX009", "SYX003", "SYX001"] });
    const order = w.calls.filter((c) => c.op === "state").map((c) => c.ticker);
    say(r.status === "read" && r.names === 6 && r.today === 3 && r.stored === 5 && r.written === 6 && JSON.stringify(order.slice(0, 3)) === JSON.stringify(["SYX009", "SYX003", "SYX001"]),
      "TODAY'S SCREENER NAMES ARE READ FIRST: a name the stored universe lacks is read too, and the stored names follow");
    say(/6 of 6 name\(s\) written/.test(M.precloseSaid(r)) && /3 on today's screener, 5 in the stored universe/.test(M.precloseSaid(r)), "the line says where the names came from");
    for (const readToday of [async () => { throw new Error("screener down"); }, async () => null, async () => []]) {
      const f = world({ names: NAMES });
      const rr = await run(f, { readToday });
      say(rr.status === "read" && rr.names === 5 && rr.today === null && rr.written === 5 && /no screener read today/.test(M.precloseSaid(rr)),
        "A SCREENER READ THAT FAILS OR COMES BACK EMPTY LEAVES THE STORED UNIVERSE AS THE LIST, never a failed run");
    }
    const fw = world({ names: NAMES, already: new Map([["quotes:SYX008", "2026-12-04"]]) });
    const fr = await run(fw, { funds: ["SYX008", "SYX001"], readToday: async () => ["SYX003"], retire: fw.deps.retire });
    const fo = fw.calls.filter((c) => c.op === "state").map((c) => c.ticker);
    say(fr.names === 6 && fr.funds === 2 && fr.written === 6 && JSON.stringify(fo) === JSON.stringify(["SYX008", "SYX001", "SYX003", "SYX002", "SYX004", "SYX005"]) && fw.retired.length === 0 && /, 2 carded fund\(s\) first/.test(M.precloseSaid(fr)),
      "THE CARDED FUNDS ARE READ FIRST, so a short window costs a name at the end of the list and never SPY, and their keys are not retired");
    const g = world({ names: NAMES });
    const rg = await run(g, { readToday: async (day) => (day === DAY ? ["SYX002"] : ["SYX008"]) });
    say(rg.today === 1 && g.calls[0].ticker === "SYX002", "the screener is asked for the session the window belongs to");
  }

  {
    const w = world({ names: NAMES, at: START - 25 * MIN });
    const r = await run(w);
    say(r.status === "read" && r.written === 5, "a start before the window waits for it and then reads");
    say(!/fund/.test(M.precloseSaid(r)), "and a line that says nothing of funds when none was asked for");
    say(w.sleeps.length === 3 && w.sleeps.every((ms) => ms <= M.PRECLOSE_BEAT_MS) && w.sleeps.reduce((a, b) => a + b, 0) === 25 * MIN, "in beats of at most ten minutes that add up to the wait");
    say(w.calls.length > 0 && w.calls.every((c) => c.at >= START), "and makes no feed call before the window opens");
  }

  for (const [at, why] of [[START - 151 * MIN, "too early"], [END, "the window has passed"], [Date.parse("2026-12-25T20:40:00Z"), "no session today"]]) {
    const w = world({ names: NAMES, at });
    const r = await run(w);
    say(r.status === "left" && r.why === why && w.calls.length === 0 && w.published.length === 0 && w.sleeps.length === 0, `${why}: the reader leaves without a call, a write or a wait`);
    say(/nothing to do/.test(M.precloseSaid(r)), `${why}: and says so`);
  }

  for (const universe of [null, { t: [] }, { rows: [] }]) {
    const w = world({ names: NAMES, universe });
    const r = await run(w);
    say(r.status === "failed" && w.calls.length === 0 && /FAILED/.test(M.precloseSaid(r)), "an unreadable or empty universe fails the run before any feed call");
  }
  {
    const w = world({ names: [], universe: { t: ["SYX001", "bad ticker", 7, "SYX001", "syx002"] } });
    const r = await run(w);
    say(r.names === 1 && r.written === 1, "a name is read once, and only a ticker is a name");
  }

  {
    const already = new Map([["quotes:SYX001", DAY], ["quotes:SYX002", DAY], ["quotes:SYX003", "2026-12-04"]]);
    const w = world({ names: NAMES, already });
    const r = await run(w);
    say(r.already === 2 && r.todo === 3 && r.written === 3, "names already held for the session are not read again, one held for an earlier session is");
    say(w.calls.every((c) => !["SYX001", "SYX002"].includes(c.ticker)), "no call is spent on them");
    const all = world({ names: NAMES, already: new Map(NAMES.map((t) => ["quotes:" + t, DAY])) });
    const done = await run(all);
    say(done.status === "left" && done.why === "already read for this session" && all.calls.length === 0, "a second start in one session reads nothing");
  }

  {
    const w = world({ names: NAMES, script: { SYX002: { print: "po" }, SYX003: { printDay: "2026-12-04" }, SYX004: { px: 0 } } });
    const r = await run(w);
    say(r.noPrint === 3 && r.written === 2, "A NAME WITH NO REGULAR-SESSION PRINT OF TODAY IS NOT WRITTEN: a post-market print, a print of another day and a zero price");
    say(["SYX002", "SYX003", "SYX004"].every((t) => w.calls.filter((c) => c.ticker === t).length === 1) && !w.published.some((p) => ["quotes:SYX002", "quotes:SYX003", "quotes:SYX004"].includes(p.key)), "and costs one call, not a chain read");
    say(r.done === false, "two of five written is under half, so the run is not done");
    const most = world({ names: NAMES, script: { SYX002: { print: "po" }, SYX003: { print: "po" } } });
    say((await run(most)).done === true, "three of five is");
  }

  {
    const w = world({ names: NAMES, script: { SYX002: { pages: [chainRows("SYX002", 30, { bid: 0, ask: 0.05 })] }, SYX003: { pages: [[]] } } });
    const r = await run(w);
    say(r.noQuotes === 2 && r.written === 3 && !w.published.some((p) => p.key === "quotes:SYX002" || p.key === "quotes:SYX003"), "a chain with no two-sided quote is not written");
  }

  {
    const w = world({ names: ["SYX001", "SYX002", "SYX003", "SYX004", "SYX005"], script: {
      SYX001: { pages: [FULL[0], chainRows("SYX001", 30, { from: 9000 })] },
      SYX002: { pages: FULL },
      SYX003: { pages: [FULL[0], chainRows("SYX001", 30, { from: 9000 })], oneBased: true },
      SYX004: { pages: [FULL[0], FULL[1], FULL[2]], failPage: 1 },
      SYX005: { pages: [chainRows("SYX005", 499)] },
    } });
    const r = await run(w, { lanes: 1 });
    const pagesOf = (t) => w.calls.filter((c) => c.ticker === t && c.op === "chain").map((c) => c.page);
    const nOf = (t) => (w.published.find((p) => p.key === "quotes:" + t) || { body: { n: -1 } }).body.n;
    say(r.written === 5, "every paging shape ends in a written body");
    say(JSON.stringify(pagesOf("SYX001")) === "[0,1]" && nOf("SYX001") === CHAIN_PAGE_SIZE + 30, "a full first page is followed by the next, and a short page ends the read");
    say(JSON.stringify(pagesOf("SYX002")) === "[0,1,2]" && nOf("SYX002") === CHAIN_PAGE_SIZE * CHAIN_MAX_PAGES, "A CHAIN IS READ FOR AT MOST THREE PAGES");
    say(JSON.stringify(pagesOf("SYX003")) === "[0,1,2]" && nOf("SYX003") === CHAIN_PAGE_SIZE + 30, "a feed that counts pages from one is read past its repeated first page");
    say(JSON.stringify(pagesOf("SYX004")) === "[0,1]" && nOf("SYX004") === CHAIN_PAGE_SIZE, "a later page that fails keeps the pages before it");
    say(JSON.stringify(pagesOf("SYX005")) === "[0]", "a short first page is the whole chain: no second call");
    say(r.calls === w.calls.length, "every call is counted, the spot reads among them");
  }

  {
    const w = world({ names: NAMES, script: { SYX002: { fail: "state" }, SYX004: { fail: "chain" } } });
    const r = await run(w);
    say(r.failed === 2 && r.written === 3 && r.first.length === 2 && /HTTP 50[03]/.test(r.first[0]), "a name whose read fails is counted with its reason and the others are written");
    say(/first failure: /.test(M.precloseSaid(r)), "and the line names the first failure");
  }

  {
    const many = Array.from({ length: 30 }, (_, i) => "SYX" + String(100 + i));
    const w = world({ names: many, at: START, callMs: MIN });
    const r = await run(w, { lanes: 1 });
    say(r.written === 10 && r.late === 20, "WHEN THE WINDOW SHUTS THE REST ARE LEFT: ten names at two minutes each fill twenty minutes");
    say(w.calls.every((c) => c.at < END) && w.published.every((p) => p.at <= END), "no name is started at or after the guard");
    say(r.done === false && /20 left when the window shut/.test(M.precloseSaid(r)), "the run is not done and says how many it left");
  }

  {
    const many = Array.from({ length: 1010 }, (_, i) => "SY" + "ABCDEFGHIJ"[Math.floor(i / 101)] + String(100 + (i % 101) * 7).padStart(3, "0"));
    const script = Object.fromEntries(many.map((t) => [t, { pages: FULL }]));
    const w = world({ names: many, callMs: 0, script });
    const r = await run(w, { lanes: 1 });
    say(r.calls === LEAF.PRECLOSE.MAX_CALLS && w.calls.length === LEAF.PRECLOSE.MAX_CALLS, "THE RUN STOPS AT ITS CALL CEILING: a thousand names at four calls each");
    say(r.written === 1000 && r.late === 10, "and the names past it are left, not half read");
  }

  {
    const stale = Array.from({ length: 60 }, (_, i) => "quotes:GONE" + (i % 10) + (i >= 10 ? "." + String.fromCharCode(65 + Math.floor(i / 10)) : ""));
    const already = new Map([...stale.map((k) => [k, "2026-12-04"]), ["quotes:SYX001", "2026-12-04"], ["card:GONE9", "2026-12-04"]]);
    const w = world({ names: NAMES, already, script: { retireRefused: [stale.slice().sort()[0]] } });
    const r = await run(w);
    say(w.retired.length === M.PRECLOSE_RETIRE_MAX && w.retired.every((k) => stale.includes(k)), "keys of names that left the universe are retired, forty a run at most");
    say(!w.retired.includes("quotes:SYX001") && !w.retired.includes("card:GONE9") && !w.retired.some((k) => NAMES.includes(k.slice(7))), "never a name still in the universe, never another kind of key");
    say(r.retired === M.PRECLOSE_RETIRE_MAX - 1, "and one the store refused is not counted");
    const none = world({ names: NAMES, already });
    await run(none, { retire: null });
    say(none.retired.length === 0, "with no retire the keys are left");
  }

  {
    const w = world({ names: NAMES, leak: true });
    const r = await run(w);
    say(r.status === "threw" && r.error && r.error.fixtureLeak === true, "A FIXTURE REFUSAL STOPS THE RUN: it is never counted as one failed name");
  }
  return out;
}

async function sectionBattery(S) {
  const out = [];
  const say = (c, m) => { said++; if (!c) out.push(m); };
  const tickers = ["SYX001", "SYX002", "SYX003", "SYX004", "SYX005", "SYX006"];
  const good = (t) => bodyOf(LEAF, { ticker: t, rows: chainRows(t, 12) });
  const stored = {
    SYX001: good("SYX001"),
    SYX002: { ...good("SYX002"), px: null },
    SYX003: good("SYX003"),
    SYX004: { ...good("SYX004"), sessionDate: "2026-12-04" },
    SYX006: good("SYX006"),
  };
  const reads = [];
  const list = async () => ({ keys: {
    "quotes:SYX001": { present: true, sessionDate: DAY }, "quotes:SYX002": { present: true, sessionDate: DAY }, "quotes:SYX003": { present: true, sessionDate: DAY },
    "quotes:SYX004": { present: true, sessionDate: "2026-12-04" }, "quotes:SYX006": { present: true, sessionDate: DAY },
  } });
  const reader = async (key) => {
    reads.push(key);
    const t = key.slice(7);
    if (t === "SYX003") return { payload: null, failed: true, status: 503 };
    return { payload: stored[t] || null };
  };
  const got = await S.loadPreclose({ tickers, sessionDate: DAY, list, read: reader, width: 2 });
  say(JSON.stringify([...got.bodies.keys()].sort()) === JSON.stringify(["SYX001", "SYX006"]), "only a body the leaf accepts is held");
  say(JSON.stringify(got.why) === JSON.stringify({ session: 1, absent: 1, "no-spot": 1, "read-failed": 1 }) || (got.why.session === 1 && got.why.absent === 1 && got.why["no-spot"] === 1 && got.why["read-failed"] === 1 && Object.keys(got.why).length === 4),
    "each name not used is counted under its reason: listed for another session, not listed, no spot, a failed read");
  say(JSON.stringify(reads.slice().sort()) === JSON.stringify(["quotes:SYX001", "quotes:SYX002", "quotes:SYX003", "quotes:SYX006"]), "A KEY LISTED FOR ANOTHER SESSION, OR NOT LISTED, IS NEVER READ");
  say(got.listed === 4, "the listing's count is kept");
  say(got.whyOf instanceof Map && got.whyOf.get("SYX005") === "absent" && got.whyOf.get("SYX004") === "absent" && got.whyOf.get("SYX002") === "unusable" && got.whyOf.get("SYX003") === "unusable" && !got.whyOf.has("SYX001") && !got.whyOf.has("SYX006"),
    "EACH NAME NOT USED KEEPS ITS OWN REASON for the card: none stored for the session, or one stored that could not be used");

  for (const broken of [async () => null, async () => ({ keys: null, failed: true }), async () => { throw new Error("down"); }]) {
    const seen = [];
    let r = null;
    try { r = await S.loadPreclose({ tickers, sessionDate: DAY, list: broken, read: async (k) => { seen.push(k); return { payload: stored[k.slice(7)] || null }; } }); } catch { r = null; }
    say(r !== null && r.bodies.size === 0 && r.why["list-failed"] === tickers.length && seen.length === 0 && r.listed === null, "a listing that fails ends the load: no key is read and every name is counted");
    say(r !== null && tickers.every((t) => r.whyOf.get(t) === "none"), "and every name's reason is that no snapshot was usable this run");
  }

  reads.length = 0;
  const funds = await S.fundQuotesOf({ mode: "cards", sessionDate: DAY, list, read: reader })(tickers);
  say(JSON.stringify([...funds.bodies.keys()].sort()) === JSON.stringify(["SYX001", "SYX006"]) && funds.whyOf.get("SYX005") === "absent" && funds.closeMs === CLOSE && reads.length === 4, "the funds' own quotes are loaded by the same rules, with the close they are measured from");
  for (const mode of ["shadow", "off"]) {
    reads.length = 0;
    const idle = await S.fundQuotesOf({ mode, sessionDate: DAY, list, read: reader })(tickers);
    say(idle.bodies.size === 0 && reads.length === 0, `in ${mode} mode a fund's card stands on the night's quotes and nothing is read`);
  }

  const quantRows = new Map([
    ["SYX001", chainRows("SYX001", 12)],
    ["SYX006", chainRows("SYX006", 40)],
    ["SYX009", chainRows("SYX009", 12)],
  ]);
  const bodies = new Map([["SYX006", good("SYX006")], ["SYX001", good("SYX001")], ["SYX008", good("SYX008")]]);
  const laid = S.overlayAll(quantRows, bodies);
  say(JSON.stringify([...laid.rows.keys()]) === JSON.stringify(["SYX001"]) && laid.thin === 1, "A THIN SNAPSHOT IS NOT USED: twelve of forty quoted contracts is under the share line");
  say(laid.px.get("SYX001") === 50 && !laid.px.has("SYX006"), "a used name carries its own spot, an unused one none");
  say(laid.at.get("SYX001") === new Date(CLOSE - 15 * MIN).toISOString() && !laid.at.has("SYX006"), "and its own read time");
  say(laid.thinned instanceof Set && laid.thinned.has("SYX006") && laid.thinned.size === 1, "a thin one is named, so its card can say why");
  say(laid.matched === 12 && laid.quoted === 12 && laid.first === CLOSE - 15 * MIN && laid.last === CLOSE - 15 * MIN, "the matches and the read times are those of the names used");
  say(S.overlayAll(quantRows, new Map()).rows.size === 0 && S.overlayAll(quantRows, new Map()).first === null, "no body is no overlay");
  return out;
}

function storeBattery(S, D) {
  const out = [];
  const say = (c, m) => { said++; if (!c) out.push(m); };
  say(S.ingestKeyParts("quotes:NVDA").valid === true && S.ingestKeyParts("quotes:BRK.B").valid === true, "the door accepts quotes:<ticker>");
  say(S.ingestKeyParts("quotes:nvda").valid === false && S.ingestKeyParts("quotes:").valid === false && S.ingestKeyParts("quotes").valid === false && S.ingestKeyParts("quote:NVDA").valid === false, "and nothing near it");
  say(S.INGEST_LIST_KINDS.includes("quotes"), "the listing names the kind");
  const body = bodyOf(LEAF, { ticker: "NVDA" });
  const seen = (b) => D.inspect("quotes:NVDA", JSON.stringify(b), { now: CLOSE });
  const codes = (b) => seen(b).structural.map((x) => x.code + ":" + x.path).sort();
  say(seen(body).product === "quotes" && seen(body).ticker === "NVDA" && codes(body).length === 0, "the door finds nothing wrong with a body the reader writes");
  say(seen(body).session === DAY && seen(body).asof === Math.floor((CLOSE - 15 * MIN) / 60000), "and orders it by its session and read time");
  say(codes({ ...body, v: 2 }).includes("schema_version:v"), "another version is a finding");
  say(codes({ ...body, px: null }).includes("invalid_shape:px") && codes({ ...body, px: undefined }).includes("missing_key:px"), "so is a body with no spot");
  say(codes({ ...body, q: "rows" }).includes("rows_type:q") && codes({ ...body, q: undefined }).includes("missing_key:q"), "quotes that are not a list");
  say(codes({ ...body, q: [["NVDA261218C00050000", 1.2, 1.1]] }).includes("row_shape:q[0]") && codes({ ...body, q: [["NVDA261218C00050000", "1", 1.1]] }).includes("row_shape:q[0]") && codes({ ...body, q: [[1, 1, 1.1]] }).includes("row_shape:q[0]"),
    "A CROSSED, UNTYPED OR UNNAMED QUOTE ROW IS A FINDING");
  say(codes({ ...body, ticker: "AMD" }).includes("ticker_mismatch:ticker") && codes({ ...body, sessionDate: "12/07" }).includes("session_format:sessionDate") && codes({ ...body, generatedAt: "soon" }).includes("instant_format:generatedAt"), "a wrong name, session or stamp is a finding");
  return out;
}

const utc = (day, hhmm) => Date.parse(`${day}T${hhmm}:00Z`);

async function keepBattery(S) {
  const out = [];
  const say = (c, m) => { said++; if (!c) out.push(m); };
  const D1 = "2026-12-04", D2 = DAY, D3 = "2026-12-08";
  const text = (day, px, ticker = "SYX001") => JSON.stringify({ ...bodyOf(LEAF, { ticker, sessionDate: day, px, rows: chainRows(ticker, 12) }), generatedAt: new Date(utc(day, "20:45")).toISOString() });
  const meta = (day) => ({ chash: "h" + day, session: day, quality: 1, epoch: 0, asof: 1 });
  const ways = {
    "a plain write": (store, env, key, body) => store.write(env, key, body, 5),
    "the door's write": (store, env, key, body, day) => store.doorWrite(env, key, body, 5, meta(day)),
    "the door's batch": (store, env, key, body, day) => store.doorBatch(env, [{ key: "card:SYX001", payload: "{}", m: meta(day) }, { key, payload: body, m: meta(day) }], 5),
  };
  for (const [title, put] of Object.entries(ways)) {
    const f = fakeD1(), env = { DB: f.D1 }, store = S.createFlowsStore({ ensureFlowsTables: async () => {} });
    const at = (id) => { const r = f.db.prepare("SELECT payload AS p FROM flows_payload WHERE id = ?").get(id); return r ? JSON.parse(r.p) : null; };
    const said1 = (id) => { const b = at(id); return b ? b.sessionDate + "/" + b.px : null; };
    await put(store, env, "quotes:SYX001", text(D1, 50), D1);
    say(said1("quotes:SYX001") === D1 + "/50" && said1("quotes-prev:SYX001") === null, `${title}: a first session has nothing before it`);
    const from = f.trips.length;
    const done = await put(store, env, "quotes:SYX001", text(D2, 51), D2);
    say(said1("quotes:SYX001") === D2 + "/51" && said1("quotes-prev:SYX001") === D1 + "/50", `${title}: A NEW SESSION KEEPS THE ONE BEFORE IT, whole, beside its own`);
    say(f.trips.length - from === 1, `${title}: in the same trip, so neither is ever stored without the other`);
    await put(store, env, "quotes:SYX001", text(D2, 52), D2);
    say(said1("quotes:SYX001") === D2 + "/52" && said1("quotes-prev:SYX001") === D1 + "/50", `${title}: a second read of the same session does not push the earlier one out`);
    await put(store, env, "quotes:SYX001", text(D3, 53), D3);
    say(said1("quotes:SYX001") === D3 + "/53" && said1("quotes-prev:SYX001") === D2 + "/52", `${title}: the next session moves both on by one`);
    await put(store, env, "quotes:SYX001", text(D1, 49), D1);
    say(said1("quotes-prev:SYX001") === D2 + "/52", `${title}: a body of an older session never becomes the later one's past`);
    await put(store, env, "card:SYX001", text(D1, 1), D1);
    await put(store, env, "card:SYX001", text(D3, 2), D3);
    say(said1("quotes-prev:SYX001") === D2 + "/52" && f.db.prepare("SELECT count(*) AS n FROM flows_payload WHERE id LIKE '%-prev:%'").get().n === 1, `${title}: no other key is kept twice`);
    const gone = await store.remove(env, "quotes:SYX001");
    say(at("quotes:SYX001") === null && at("quotes-prev:SYX001") === null && gone === 2, `${title}: a name that is retired leaves with both`);
  }
  {
    const f = fakeD1(), env = { DB: f.D1 }, store = S.createFlowsStore({ ensureFlowsTables: async () => {} });
    say(await store.doorWrite(env, "quotes:SYX001", text(D1, 50), 5, meta(D1)) === 1, "a first session is one row written, though nothing was there to keep");
    say(await store.doorWrite(env, "quotes:SYX001", text(D2, 51), 6, meta(D2), { enforce: true }) === 1, "the door is told of the row it wrote, not of the copy");
    say(await store.doorWrite(env, "quotes:SYX001", text(D2, 51), 7, meta(D2), { enforce: true }) === 0, "and of none when the same body comes again");
    const row = f.db.prepare("SELECT session, chash FROM flows_payload WHERE id = 'quotes-prev:SYX001'").get();
    say(row && row.session === D1 && row.chash === "h" + D1, "the copy keeps the session and the hash of the body it is");
  }
  {
    const f = fakeD1(), env = { DB: f.D1 }, store = S.createFlowsStore({ ensureFlowsTables: async () => {} }), names = Array.from({ length: 21 }, (_, i) => "SYX" + String(100 + i));
    const items = (day) => names.map((t) => ({ key: "quotes:" + t, payload: text(day, 50, t), m: meta(day) }));
    const first = await store.doorBatch(env, items(D1), 5), from = f.trips.length, second = await store.doorBatch(env, items(D2), 6);
    say(first.results.length === 21 && first.results.every((r) => r.ok && r.changed === 1) && second.results.every((r) => r.ok && r.changed === 1), "a batch answers each key for its own row, whether or not there was one to keep");
    say(f.trips.slice(from).every((t) => t.sqls.length <= DOOR.DOOR_LIMITS.statementsPerBatch) && second.trips === 3 && f.db.prepare("SELECT count(*) AS n FROM flows_payload WHERE id LIKE 'quotes-prev:%'").get().n === 21, "and counts the copies among the statements a trip may carry");
  }
  say(S.ingestKeyParts("quotes-prev:SYX001").valid === false && !S.INGEST_LIST_KINDS.includes("quotes-prev"), "NO WRITER CAN POST THE KEPT COPY: only the store makes it");
  return out;
}
const DISPATCH_URL = "https://api.github.com/repos/anilkaya001/anilkaya.org/actions/workflows/flows-preclose.yml/dispatches";

async function dispatchBattery(L, W) {
  const out = [];
  const say = (c, m) => { said++; if (!c) out.push(m); };
  const modes = ["on", " ON ", "On"].map(L.precloseDispatchMode);
  const offs = [undefined, null, "", "off", "yes", "true", "1", "onn", "shadow"].map(L.precloseDispatchMode);
  say(modes.every((m) => m === "on") && offs.every((m) => m === "off"), "THE DISPATCH IS ON ONLY FOR THE WORD on: unset, misspelt or any other word is off");
  const due = (ms, day = null, clock = null) => L.precloseDispatchDue(ms, clock, day);
  say(due(START - L.PRECLOSE.DISPATCH_FROM_MIN * MIN - 1).why === "before" && due(START - L.PRECLOSE.DISPATCH_FROM_MIN * MIN).due === true,
    "a dispatch is due from forty-five minutes before the window opens, and not a millisecond earlier");
  say(due(START - L.PRECLOSE.DISPATCH_UNTIL_MIN * MIN - 1).due === true && due(START - L.PRECLOSE.DISPATCH_UNTIL_MIN * MIN).why === "late" && due(CLOSE).why === "late",
    "and until five minutes before it opens: later, the run could not be up in time, so none is sent");
  say(due(utc(DAY, "20:00"), DAY).why === "dispatched" && due(utc(DAY, "20:00"), "2026-12-04").due === true,
    "A SESSION ALREADY DISPATCHED IS NOT DISPATCHED AGAIN, and the day recorded for an earlier session does not stop today's");
  say(due(utc("2026-12-25", "20:00")).why === "no session today" && due(utc("2026-12-05", "20:00")).why === "no session today" && due(NaN).why === "no session today",
    "a holiday, a Saturday and no time start nothing");
  say(due(utc("2026-11-27", "17:00")).due === true && due(utc("2026-11-27", "17:30")).due === true && due(utc("2026-11-27", "20:00")).why === "late",
    "an early close moves the dispatch with its window: 17:00 and 17:30 UTC on the day after Thanksgiving");
  say(due(utc("2026-08-24", "19:00")).due === true && due(utc("2026-08-24", "19:30")).due === true && due(utc("2026-08-24", "20:00")).why === "late",
    "and summer time moves it an hour earlier");
  let sessions = 0;
  let short = [];
  for (let ms = Date.parse("2026-01-01T12:00:00Z"); ms <= Date.parse("2027-12-31T12:00:00Z"); ms += 86400000) {
    const day = new Date(ms).toISOString().slice(0, 10);
    const w = L.precloseWindow(day);
    if (!w) continue;
    sessions++;
    const firings = [];
    for (let m = 12 * 60; m < 24 * 60; m += 30) {
      const at = Date.parse(`${day}T00:00:00Z`) + m * MIN;
      if (L.precloseDispatchDue(at).due) firings.push(at);
    }
    const reaches = firings.every((f) => [0, 1, 5, 10, 15].every((d) => ["wait", "read"].includes(L.precloseAction(f + d * MIN).act)));
    if (firings.length !== 2 || w.startMs - firings[0] < 30 * MIN || !reaches) short.push(day);
  }
  say(sessions > 495 && short.length === 0,
    `EVERY SESSION OF 2026 AND 2027 HAS TWO HALF-HOURLY FIRINGS THAT DISPATCH, the first at least thirty minutes before the window, and a run that starts up to fifteen minutes after either reaches it: ${sessions} sessions, ${short.length} short (${short.slice(0, 3).join(", ")})`);

  const world = ({ token = "t0ken", mode = "on", answer = () => 204, fail = false } = {}) => {
    const f = fakeD1();
    const posts = [];
    const errors = [];
    if (fail) {
      const down = async () => { throw new Error("store down"); };
      f.D1.prepare = () => ({ bind() { return this; }, first: down, run: down, all: down });
    }
    const env = { DB: f.D1, ...(mode === null ? {} : { FLOWS_PRECLOSE_DISPATCH: mode }), ...(token ? { GITHUB_DISPATCH_TOKEN: token } : {}) };
    const fetchImpl = async (url, init) => {
      posts.push({ url: String(url), method: init && init.method, auth: init && init.headers && init.headers.Authorization, body: init && init.body ? JSON.parse(init.body) : null });
      return { status: answer(posts.length) };
    };
    const log = { error: (line) => errors.push(JSON.parse(line).message), warn: () => {} };
    const tick = (at) => W.precloseTick(env, at, { fetchImpl, log }).catch((error) => ({ threw: String(error && error.message) }));
    const row = () => f.db.prepare("SELECT preclose_day AS d, preclose_dispatched_at AS at FROM flows_clock WHERE id = 1").get() || null;
    return { f, env, posts, errors, tick, row };
  };
  W.memoClock(null, 0);
  {
    const w = world({ mode: null });
    const r = await w.tick(utc(DAY, "20:00"));
    say(r.skipped === "off" && w.f.trips.length === 0 && w.posts.length === 0, "WITH THE SWITCH UNSET THE WORKER STARTS NOTHING, and reads nothing");
    say(W.precloseDispatchOn({ FLOWS_PRECLOSE_DISPATCH: " On " }) === true && W.precloseDispatchOn({ FLOWS_PRECLOSE_DISPATCH: "yes" }) === false && W.precloseDispatchOn(null) === false,
      "the Worker reads the switch through the leaf's rule");
  }
  {
    const w = world();
    const before = await w.tick(utc(DAY, "19:30"));
    say(before.why === "before" && w.f.trips.length === 0 && w.posts.length === 0, "OUTSIDE ITS MINUTES THE TICK MAKES NO STORE TRIP AND NO CALL: the other forty-six firings of a day cost nothing");
    const first = await w.tick(utc(DAY, "20:00"));
    const p = w.posts[0];
    say(first.due === true && first.recorded === true && w.posts.length === 1 && p && p.url === DISPATCH_URL && p.method === "POST" && p.auth === "Bearer t0ken" &&
      JSON.stringify(p.body) === JSON.stringify({ ref: "main", inputs: {} }),
      "AT 20:00 UTC THE WORKER DISPATCHES THE PRE-CLOSE READER, once, on main, with no input, so the run reads the feed");
    say(JSON.stringify(w.row()) === JSON.stringify({ d: DAY, at: utc(DAY, "20:00") }), "and records the session and the time it did");
    const second = await w.tick(utc(DAY, "20:30"));
    say(second.why === "dispatched" && w.posts.length === 1, "THE SECOND FIRING SEES THE RECORD AND SENDS NOTHING");
    const late = await w.tick(utc(DAY, "21:00"));
    say(late.why === "late" && w.posts.length === 1, "and the firing at the close sends nothing");
    const next = await w.tick(utc("2026-12-08", "20:00"));
    say(next.due === true && w.posts.length === 2 && JSON.stringify(w.row()) === JSON.stringify({ d: "2026-12-08", at: utc("2026-12-08", "20:00") }),
      "the next session is dispatched and recorded in its turn");
    say(w.errors.length === 0, "and none of it logs a failure");
  }
  {
    const w = world({ answer: (n) => (n === 1 ? 403 : 204) });
    const refused = await w.tick(utc(DAY, "20:00"));
    say(refused.sent && refused.sent.sent === false && w.row() === null && w.errors.length === 1 && w.errors[0] === "preclose dispatch failed",
      "A REFUSED DISPATCH IS NOT RECORDED AS SENT, and it is logged once");
    const retry = await w.tick(utc(DAY, "20:30"));
    say(retry.recorded === true && w.posts.length === 2 && w.row() && w.row().d === DAY, "SO THE SECOND FIRING TRIES AGAIN, and records the day when GitHub takes it");
  }
  {
    const w = world({ token: "" });
    const r = await w.tick(utc(DAY, "20:00"));
    say(r.sent && r.sent.why === "no-token" && w.posts.length === 0 && w.row() === null && w.errors.length === 0,
      "with no dispatch token nothing is sent, nothing recorded and nothing logged: GitHub's schedule is the backstop");
  }
  {
    const w = world({ fail: true });
    const r = await w.tick(utc(DAY, "20:00"));
    say(r.due === true && w.posts.length === 1 && r.recorded === false && w.errors.includes("preclose dispatch not recorded"),
      "A STORE THAT CANNOT BE READ OR WRITTEN STILL DISPATCHES: a second start costs a run, a missed one costs the session; the lost record is logged");
  }
  {
    const w = world();
    const r = await w.tick(utc("2026-12-25", "20:00"));
    say(r.why === "no session today" && w.f.trips.length === 0 && w.posts.length === 0, "a holiday makes no trip and no call");
    const early = await w.tick(utc("2026-11-27", "17:00"));
    say(early.due === true && w.posts.length === 1, "and an early close is dispatched at its own hour");
  }
  return out;
}

eq(leafBattery(LEAF), [], "the leaf holds its rules");
eq(await legBattery(LEG), [], "the reader holds its rules");
eq(await sectionBattery(SECTION), [], "the nightly's loader holds its rules");
eq(storeBattery(STORE, DOOR), [], "the door knows the key");
eq(await dispatchBattery(LEAF, LIVE), [], "the Worker starts the reader before the window");
eq(await keepBattery(STORE), [], "the store keeps the session before");
checks += said;
const RULES = said;
ok(RULES > 140, `the six batteries hold ${RULES} rules`);

const LEAF_SRC = read("shared/flows-preclose.js");
ok(!/Date\.now|new Date\(\)|Math\.random|process\.env/.test(LEAF_SRC), "the leaf reads no clock, no environment and draws no number: every time is handed to it");
ok(/from "\.\/flows-freshness\.js"/.test(LEAF_SRC) && !/from "\.\.\//.test(LEAF_SRC), "and takes the session's close from the one calendar");
eq(LEAF.PRECLOSE.MAX_ROWS, CHAIN_PAGE_SIZE * CHAIN_MAX_PAGES, "a snapshot's ceiling is the nightly's own three pages");
eq(LEAF.PRECLOSE.CALLS_PER_NAME, 1 + CHAIN_MAX_PAGES, "a name costs one spot read and at most three pages");
ok(LEAF.PRECLOSE.MAX_AGE_MIN >= LEAF.PRECLOSE.LEAD_MIN && LEAF.PRECLOSE.GUARD_MIN > 0, "a read at the window's first second is never too early for the nightly, and the window shuts before the close");
eq({ ...BUDGETS.preclose }, { window: "15:38-15:58 ET, trading days", perName: LEAF.PRECLOSE.CALLS_PER_NAME, maxCalls: LEAF.PRECLOSE.MAX_CALLS }, "the feed budget table states the reader's ceiling");
eq(Object.isFrozen(LEAF.PRECLOSE) && Object.isFrozen(LEAF.PRECLOSE.MODES) && Object.isFrozen(LEAF.PRECLOSE.SPREAD_BINS), true, "the constants are frozen");

const product = productOf("quotes:NVDA");
ok(product && product.id === "quotes" && product.family === "name" && product.capBytes <= PAYLOAD_CAP_BYTES, "the registry owns the key under the door's byte cap");
const widest = LEAF.snapBody({ ticker: "BRK.B", sessionDate: DAY, at: CLOSE - MIN, px: 498765.43,
  rows: Array.from({ length: 1500 }, (_, i) => ({ option_symbol: `BRK.B271217C${String(10000000 + i * 5000).padStart(8, "0")}`, nbbo_bid: (12345.5 + i).toFixed(2), nbbo_ask: (12345.95 + i).toFixed(2) })) });
ok(widest.n === 1500 && JSON.stringify(widest).length < product.capBytes, `the widest body, 1,500 contracts of a six-figure name, fits its cap (${JSON.stringify(widest).length} of ${product.capBytes} bytes)`);
eq(validate("quotes:NVDA", bodyOf(LEAF, { ticker: "NVDA" })).ok, true, "the payload contract passes a body the reader writes");
eq(validate("quotes:NVDA", { ...bodyOf(LEAF, { ticker: "NVDA" }), q: [["X", 2, 1]] }).ok, false, "and refuses a crossed row");
eq(validate("quotes:NVDA", { ...bodyOf(LEAF, { ticker: "NVDA" }), px: null }).ok, false, "and a body with no spot");
eq([...LEG.CARDED_FUNDS], dossierRoster({ index: INDEX_TICKERS, funds: FOCUS_FUNDS }).tickers, "EVERY FUND THAT HAS A CARD, and so a curve to draw on, HAS ITS QUOTES READ: the reader's list is the nightly's own");
ok(/sleep, uw, listQuotes, funds: CARDED_FUNDS,/.test(read("scripts/flows-preclose.mjs")), "and the reader is started with it");
{
  const nightly = JSON.stringify(dossierRoster({ index: INDEX_TICKERS, funds: FOCUS_FUNDS }).tickers);
  const short = await loadMutated("scripts/flows-legs/preclose.mjs", [["...INDEX_TICKERS, ...FOCUS_FUNDS", "...INDEX_TICKERS, ...FOCUS_FUNDS.slice(0, 3)"]]);
  ok(JSON.stringify([...LEG.CARDED_FUNDS]) === nightly && JSON.stringify([...short.CARDED_FUNDS]) !== nightly, "PLANTED WRONG BUILD caught: a reader whose list leaves out a fund the nightly builds a card for");
}
const prev = productOf("quotes-prev:NVDA");
ok(prev && prev.id === "quotes-prev" && prev.capBytes === product.capBytes && prev.exec === "store", "the registry owns the kept copy, at the same byte cap, and names the store as its writer");
eq(validate("quotes-prev:NVDA", bodyOf(LEAF, { ticker: "NVDA" })).ok, true, "under the same contract");
eq(validate("quotes-prev:NVDA", { ...bodyOf(LEAF, { ticker: "NVDA" }), q: [["X", 2, 1]] }).ok, false, "row by row");
ok(WRITE_BATCH.keyRe.test("quotes:NVDA") && !WRITE_BATCH.keyRe.test("quotes:nvda"), "the bodies travel in the batched write");

const stage = STAGES.find((x) => x.id === "preclose");
const ids = STAGES.map((x) => x.id);
ok(stage && stage.isolation === ISOLATION.isolated && stage.publishes.length === 0, "the nightly's stage is isolated and publishes no key: a failure costs the comparison, never a card");
eq(ids.indexOf("cards"), ids.indexOf("preclose") + 1, "it runs directly before the cards, after every chain is in hand");
const SECTION_SRC = read("scripts/flows-nightly/sections/preclose.mjs");
ok(/allowFixture: DRY_RUN/.test(SECTION_SRC) && !/allowFixture: true/.test(SECTION_SRC), "a fixture body is accepted in a dry run alone");
ok(/spotOf: \(t\) => laid\.px\.get\(t\) \|\| null/.test(SECTION_SRC), "the second fit prices each name against its snapshot's own spot and never the close");
ok(!/\buw\(|\bpublish\(/.test(SECTION_SRC), "the stage reads the store and neither calls the feed nor publishes");
const CARDS_SRC = read("scripts/flows-nightly/sections/cards.mjs");
ok(/blockOf\(quantPrep, spotPx, quantPass\.crossSection\.get\(ticker\) \|\| null, onCard\)/.test(CARDS_SRC) && /pre = blockOf\(earlyPrep, early\.px\.get\(ticker\), early\.pass\.crossSection\.get\(ticker\) \|\| null, card\);/.test(CARDS_SRC),
  "the card stage prices a name on the night's quotes against the close and on the earlier quotes against their own spot");
ok(/let picked = pickEngine\(\{ mode: quoteMode, night, pre, stamp: earlyStamp, why: nightWhy \}\);/.test(CARDS_SRC) && /const block = picked\.block;\n\s*engineOut = QP\.attachEngine\(card, block\);/.test(CARDS_SRC),
  "THE LEAF'S CHOICE IS THE BLOCK THE CARD CARRIES: the earlier quotes only in cards mode, the night's otherwise");
ok(/const enginePrep = earlyStamp \? earlyPrep : quantPrep;/.test(CARDS_SRC) && /let card = makeCard\(enginePrep\);/.test(CARDS_SRC) && (CARDS_SRC.match(/card = makeCard\(quantPrep\);/g) || []).length === 2,
  "the card's own levels come from the quotes its engine is priced on, and a block that fails puts both back on the night's quotes");
ok(/quoteMode = preclose && preclose\.mode \? preclose\.mode : precloseMode\(process\.env\.FLOWS_PRECLOSE\)/.test(CARDS_SRC), "with no comparison tonight the mode is still the switch's");
ok(!/FLOWS_PRECLOSE\b/.test(read("wrangler.toml").replace(/FLOWS_PRECLOSE_DISPATCH/g, "")), "and the switch is the nightly's alone, not the Worker's");
ok(/if \(pre && night\) \{\s+blockTally\(early\.tally\.post, night\);\s+blockTally\(early\.tally\.pre, pre\);/.test(CARDS_SRC), "and both blocks of a name are tallied together or not at all");

{
  const fake = (t) => fakePreclose(t, chainRows(t, 30, { bid: 1, ask: 1.4 }), { sessionDate: DAY, closeMs: CLOSE, px: 50 });
  const kinds = { absent: 0, noSpot: 0, thin: 0, full: 0 };
  for (let i = 0; i < 400; i++) {
    const t = "SYX" + String(i).padStart(3, "0");
    const body = fake(t);
    if (body === null) { kinds.absent++; continue; }
    ok(body.fixture === true && LEAF.usableSnap(body, { ticker: t, sessionDate: DAY, closeMs: CLOSE }).why === "fixture", `${t}: a dry-run snapshot is marked a fixture and refused outside a dry run`);
    if (body.px === null) kinds.noSpot++;
    else if (body.n < 30) kinds.thin++;
    else {
      kinds.full++;
      if (kinds.full === 1) ok(body.q.every((r) => r[1] > 1 && r[2] < 1.4 && r[2] > r[1]), "its quotes are the nightly's own, tighter");
    }
  }
  ok(kinds.absent > 20 && kinds.noSpot > 20 && kinds.thin > 20 && kinds.full > 200, `the dry run reaches every branch: ${JSON.stringify(kinds)}`);
  eq(FAKE_PRECLOSE.leadMin < LEAF.PRECLOSE.MAX_AGE_MIN, true, "and stamps its bodies inside the age bound");
}

{
  const yml = read(".github/workflows/flows-preclose.yml");
  const nightly = read(".github/workflows/flows-pipeline.yml");
  const crons = [...yml.matchAll(/- cron: "(\d+) (\d+) \* \* 1-5"/g)].map((m) => ({ minute: Number(m[1]), hour: Number(m[2]) }));
  eq(crons.length, 5, "five weekday starts");
  eq([...yml.matchAll(/- cron: /g)].length, crons.length, "and no other schedule");
  let trading = 0, holidays = 0, early = 0;
  for (let ms = Date.parse("2026-01-01T12:00:00Z"); ms <= Date.parse("2027-12-31T12:00:00Z"); ms += 86400000) {
    const day = new Date(ms).toISOString().slice(0, 10);
    const dow = new Date(ms).getUTCDay();
    if (dow === 0 || dow === 6) continue;
    const acts = (delay) => crons.map((c) => LEAF.precloseAction(Date.parse(`${day}T${String(c.hour).padStart(2, "0")}:${String(c.minute).padStart(2, "0")}:00Z`) + delay * MIN).act);
    if (!isTradingDay(day, null)) {
      holidays++;
      assert.ok(acts(0).every((a) => a === "leave"), `${day}: a weekday holiday starts nothing`);
      continue;
    }
    trading++;
    const w = LEAF.precloseWindow(day);
    if (w.closeMs - Date.parse(day + "T00:00:00Z") < 19 * 3600000) early++;
    for (const delay of [0, 15, 30, 45, 60, 90]) {
      assert.ok(acts(delay).some((a) => a === "wait" || a === "read"), `${day}: a start ${delay} minutes late still reaches the window`);
    }
    assert.ok(acts(0).filter((a) => a === "wait" || a === "read").length >= 2, `${day}: two starts can reach the window, so one lost start costs nothing`);
  }
  checks += trading * 7 + holidays;
  ok(trading > 495 && holidays >= 15 && early === 3, `EVERY SESSION OF 2026 AND 2027 IS REACHED BY A START UP TO NINETY MINUTES LATE: ${trading} sessions, ${early} early closes, ${holidays} weekday holidays`);

  const pins = (text) => [...text.matchAll(/uses: (\S+)/g)].map((m) => m[1]).sort();
  ok(pins(yml).length === 2 && pins(yml).every((p) => /@[0-9a-f]{40}$/.test(p) && pins(nightly).includes(p)), "its two actions are pinned to the commits the nightly pins");
  const timeout = Number(/timeout-minutes: (\d+)/.exec(yml)[1]);
  ok(timeout >= LEAF.PRECLOSE.EARLY_MIN + LEAF.PRECLOSE.LEAD_MIN + 10 && timeout <= 600, `the job may wait out the early bound and read the window inside its ${timeout} minutes, and never runs ten hours`);
  ok(/concurrency:\n {2}group: flows-preclose\n {2}cancel-in-progress: false/.test(yml), "one reader at a time, and a waiting one is never cancelled");
  ok(/^permissions:\n {2}contents: read$/m.test(yml) && !/write/.test(yml), "it holds no write permission");
  ok(/UW_API_KEY: \$\{\{ secrets\.UW_API_KEY \}\}/.test(yml) && /FLOWS_INGEST_TOKEN: \$\{\{ secrets\.FLOWS_INGEST_TOKEN \}\}/.test(yml) && !/FLOWS_UW_PLAN/.test(yml), "it reads with the nightly's own credentials, and names no plan: it runs no governor");
  ok(/FLOWS_UW_TIMEOUT_MS: "15000"/.test(yml), "each feed call is bounded at fifteen seconds, so one stalled call cannot eat the window");
  ok(/run: node scripts\/flows-preclose\.mjs --dry-run/.test(yml) && /run: node scripts\/flows-preclose\.mjs\n/.test(yml), "and proves itself on fixtures before it reads");
  ok(/FLOWS_PRECLOSE: \$\{\{ vars\.FLOWS_PRECLOSE \|\| 'cards' \}\}/.test(nightly), "the nightly prices the cards on the earlier quotes, and runs the comparison beside them, unless the repository variable says otherwise");
  ok(/for wf in [^;]*flows-preclose\.yml[^;]*; do/.test(nightly), "and the weekly keepalive keeps the reader's schedule enabled");
}

{
  globalThis.HTMLRewriter ??= class { on() { return this; } transform(r) { return r; } };
  const realFetch = globalThis.fetch;
  const run = async (extra) => {
    const posts = [];
    globalThis.fetch = async (url, init) => {
      if (init && init.method === "POST") posts.push(String(url));
      return init && init.method === "POST" ? new Response(null, { status: 204 }) : new Response("{}", { status: 404 });
    };
    const worker = (await import("../worker.js?preclose=" + JSON.stringify(extra).length + posts.length)).default;
    const f = fakeD1();
    const background = [];
    const quiet = { error: console.error, warn: console.warn, log: console.log };
    console.error = console.warn = console.log = () => {};
    try {
      await worker.scheduled({ cron: "*/30 * * * *", scheduledTime: utc(DAY, "20:00") }, { DB: f.D1, GITHUB_DISPATCH_TOKEN: "t0ken", ...extra },
        { waitUntil: (p) => background.push(Promise.resolve(p).catch(() => {})) });
      await Promise.all(background);
    } finally {
      Object.assign(console, quiet);
      globalThis.fetch = realFetch;
    }
    return { posts, row: f.db.prepare("SELECT preclose_day AS d FROM flows_clock WHERE id = 1").get() || null };
  };
  LIVE.memoClock(null, 0);
  const on = await run({ FLOWS_PRECLOSE_DISPATCH: "on" });
  ok(on.posts.filter((u) => u === DISPATCH_URL).length === 1 && on.row && on.row.d === DAY,
    "THE WORKER'S HALF-HOURLY FIRING AT 20:00 UTC SENDS THE ONE DISPATCH AND RECORDS IT (worker.js scheduled, a scripted GitHub)");
  const off = await run({});
  ok(off.posts.every((u) => u !== DISPATCH_URL), "and with the switch unset that firing sends none");
  const shipped = /^FLOWS_PRECLOSE_DISPATCH = "on"$/m.test(read("wrangler.toml"));
  const staging = /FLOWS_PRECLOSE_DISPATCH/.test(read("wrangler.staging.toml"));
  ok(shipped && !staging, "the switch ships on in production and is not set on staging, which has no dispatch token");
}

{
  eq([...LEG.CARDED_FUNDS], ["SPY", "QQQ", "IWM", "GLD", "IAU", "SLV", "CPER", "COPX", "GDX", "GDXJ", "SIL", "SILJ"], "the twelve carded funds");
  eq([...LEG.CARDED_FUNDS], dossierRoster({ index: INDEX_TICKERS, funds: FOCUS_FUNDS }).tickers, "THE READER'S FUNDS ARE THE FUNDS THE NIGHTLY BUILDS CARDS FOR, from the same two lists");
  ok(LEG.CARDED_FUNDS.length * LEAF.PRECLOSE.CALLS_PER_NAME <= 0.02 * LEAF.PRECLOSE.MAX_CALLS, "which cost at most 48 of the reader's 4,000 calls");
  const entry = read("scripts/flows-preclose.mjs"), focus = read("scripts/flows-nightly/sections/focus.mjs");
  ok(/sleep, uw, listQuotes, funds: CARDED_FUNDS,/.test(entry), "the reader is started with them");
  ok(/await ctx\.preclose\.fundQuotes\(roster\.tickers\)/.test(focus) && /const early = DRY_RUN \? fakeFundQuotes\(.*\) : quotes;/.test(focus) && /fundPrep\(\{ ticker, rows: merged\.rows, spot, quotes: early, fit \}\)/.test(focus) && /spot: held\.stamp \? held\.spot : /.test(focus), "and the stage that builds their cards fits them on what was read");
}

const LEAF_PATH = "shared/flows-preclose.js";
const LEAF_PLANTS = [
  ["the window opens after the close", [["startMs: closeMs - PRECLOSE.LEAD_MIN * 60000", "startMs: closeMs + PRECLOSE.LEAD_MIN * 60000"]]],
  ["no guard before the close", [["endMs: closeMs - PRECLOSE.GUARD_MIN * 60000", "endMs: closeMs"]]],
  ["a start at any hour waits", [["  if (w.startMs - nowMs > PRECLOSE.EARLY_MIN * 60000) return { act: \"leave\", why: \"too early\", ...w };\n", ""]]],
  ["the reader reads an hour early", [["if (nowMs >= w.startMs) return { act: \"read\", ...w };", "if (nowMs >= w.startMs - 3600000) return { act: \"read\", ...w };"]]],
  ["a holiday has a window", [["if (typeof day !== \"string\" || !isTradingDay(day, clock)) return null;", "if (typeof day !== \"string\") return null;"]]],
  ["unset means off", [["return word === \"off\" ? \"off\" : word === \"cards\" ? \"cards\" : \"shadow\";", "return word === \"shadow\" ? \"shadow\" : word === \"cards\" ? \"cards\" : \"off\";"]]],
  ["the cards mode read as the comparison", [["word === \"cards\" ? \"cards\" : \"shadow\"", "word === \"cards\" ? \"shadow\" : \"shadow\""]]],
  ["any word that starts with card prices the cards", [["word === \"cards\" ? \"cards\"", "word.startsWith(\"card\") ? \"cards\""]]],
  ["a stamp read after the close", [["!(atMs < closeMs) || ", ""]]],
  ["a stamp of any age", [[" || closeMs - atMs > PRECLOSE.MAX_AGE_MIN * 60000) return null;", ") return null;"]]],
  ["a stamp with no spot", [["  if (spot === null || !(spot > 0)) return null;\n", ""]]],
  ["the minutes cut, not rounded", [["before: Math.round((closeMs - atMs) / 60000)", "before: Math.floor((closeMs - atMs) / 60000)"]]],
  ["an unknown reason kept", [["why: PRECLOSE.NIGHT_WHY.includes(why) ? why : \"absent\"", "why: why || \"absent\""]]],
  ["the earlier block published in shadow mode", [["if (mode !== \"cards\") return", "if (mode === \"off\") return"]]],
  ["the night's block published in cards mode", [["if (isBlock(pre) && stamp && stamp.basis === \"preclose\") return", "if (false && isBlock(pre)) return"]]],
  ["a block priced with no stamp published as the earlier one", [["if (isBlock(pre) && stamp && stamp.basis === \"preclose\") return { block: { ...pre, quotes: stamp }, basis: \"preclose\" };", "if (isBlock(pre)) return { block: { ...pre, quotes: stamp }, basis: \"preclose\" };"]]],
  ["the stamp written into the engine's own block", [["return { block: { ...pre, quotes: stamp }, basis: \"preclose\" };", "return { block: Object.assign(pre, { quotes: stamp }), basis: \"preclose\" };"]]],
  ["the night's block left unstamped in cards mode", [["return { block: { ...night, quotes: nightStamp(why) }, basis: \"night\" };", "return { block: night, basis: \"night\" };"]]],
  ["the night's reasons not counted", [["    if (typeof why === \"string\" && Object.prototype.hasOwnProperty.call(acc.why, why)) acc.why[why]++;\n", ""]]],
  ["the card count carried in shadow mode", [["if (mode === \"cards\" && cards) out.cards", "if (cards) out.cards"]]],
  ["the stored universe read before today's names", [["  add(today);\n  add(stored);", "  add(stored);\n  add(today);"]]],
  ["the funds left out", [["  add(funds);\n", ""]]],
  ["the funds after the names", [["  add(funds);\n  add(today);\n  add(stored);", "  add(today);\n  add(stored);\n  add(funds);"]]],
  ["crossed quotes kept", [["bid < 0 || !(ask > 0) || ask < bid) continue;", "bid < 0 || !(ask > 0)) continue;"]]],
  ["one-sided quotes dropped", [["ask === null || bid < 0 ||", "ask === null || !(bid > 0) ||"]]],
  ["the order follows the feed's pages", [[".sort((a, b) => (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0))", ""]]],
  ["no ceiling on a snapshot", [["    if (held.size >= PRECLOSE.MAX_ROWS) break;\n", ""]]],
  ["a zero spot kept as zero", [["px: spot !== null && spot > 0 ? spot : null", "px: spot"]]],
  ["another name's body accepted", [["  if (body.ticker !== ticker) return no(\"ticker\");\n", ""]]],
  ["another session's body accepted", [["  if (body.sessionDate !== sessionDate) return no(\"session\");\n", ""]]],
  ["a fixture body accepted", [["  if (body.fixture === true && !allowFixture) return no(\"fixture\");\n", ""]]],
  ["a body read after the close accepted", [["  if (at >= closeMs) return no(\"after-close\");\n", ""]]],
  ["a body of any age accepted", [["  if (closeMs - at > PRECLOSE.MAX_AGE_MIN * 60000) return no(\"too-early\");\n", ""]]],
  ["a body with no spot accepted", [["  if (!(num(body.px) > 0)) return no(\"no-spot\");\n", ""]]],
  ["the funds after the names", [["  add(funds);\n  add(today);\n  add(stored);", "  add(today);\n  add(stored);\n  add(funds);"]]],
  ["a fund fitted on the earlier quotes with the night's spot", [["early = fit(laid.rows, stamp.px);", "early = fit(laid.rows, spot);"]]],
  ["a fund fitted on the night's quotes under the earlier stamp", [["early = fit(laid.rows, stamp.px);", "early = fit(rows, stamp.px);"]]],
  ["a thin fund snapshot used", [["const stamp = laid && laid.usable ? precloseStamp(", "const stamp = laid ? precloseStamp("]]],
  ["a fund that cannot be fitted early is lost", [["try { early = fit(laid.rows, stamp.px); } catch { early = null; }", "early = fit(laid.rows, stamp.px); if (!early) return null;"]]],
  ["a fund's reason lost", [["why: !body ? (quotes && quotes.whyOf.get(ticker)) || \"none\" :", "why: !body ? \"none\" :"]]],
  ["an unmatched contract keeps the later quote", [["else out.push({ ...r, nbbo_bid: null, nbbo_ask: null });", "else out.push({ ...r });"]]],
  ["a thin overlay used", [["usable: matched > 0 && share >= PRECLOSE.MIN_SHARE", "usable: matched > 0"]]],
  ["the overlay writes to the nightly's rows", [["out.push({ ...r, nbbo_bid: num(q[1]), nbbo_ask: num(q[2]) });", "out.push(Object.assign(r, { nbbo_bid: num(q[1]), nbbo_ask: num(q[2]) }));"]]],
  ["stock legs counted", [["if (!l || l.type === \"S\") continue;", "if (!l) continue;"]]],
  ["one-sided legs counted", [["if (bid === null || ask === null || !(bid > 0) || ask < bid) continue;", "if (bid === null || ask === null || ask < bid) continue;"]]],
  ["every leg passes the spread line", [["if (legGate({ bid, ask, oi: 1e9 }, 1).pass) acc.legsPass++;", "acc.legsPass++;"]]],
  ["an ungraded structure counted as graded", [["if (Number.isFinite(s.grade) && s.grade >= 1) acc.graded++;", "if (Number.isFinite(s.grade)) acc.graded++;"]]],
  ["the summary shares the tally's arrays", [["spread: t.spread.slice(), gate: { ...t.gate } });", "spread: t.spread, gate: t.gate });"]]],
];
const LEG_PATH = "scripts/flows-legs/preclose.mjs";
const LEG_PLANTS = [
  ["a name with no print written", [["  if (px === null) return { status: \"noPrint\" };\n", ""]]],
  ["another day's print accepted", [["print.sessionDate === day && ", ""]]],
  ["a chain with no two-sided quote written", [["  if (!body.twoSided) return { status: \"noQuotes\" };\n", ""]]],
  ["the spot read is not counted", [["  budget.calls++;\n  const state = await uw(", "  const state = await uw("]]],
  ["names already held are read again", [["const todo = names.filter((t) => already.get(quotesKey(t)) !== day);", "const todo = names.slice();"]]],
  ["reading goes on after the window shuts", [["if (expired() || budget.calls + PRECLOSE.CALLS_PER_NAME > PRECLOSE.MAX_CALLS) { out.late++; continue; }", "if (budget.calls + PRECLOSE.CALLS_PER_NAME > PRECLOSE.MAX_CALLS) { out.late++; continue; }"]]],
  ["no call ceiling", [["if (expired() || budget.calls + PRECLOSE.CALLS_PER_NAME > PRECLOSE.MAX_CALLS) { out.late++; continue; }", "if (expired()) { out.late++; continue; }"]]],
  ["three pages of every name", [["while (pages[pages.length - 1].length >= CHAIN_PAGE_SIZE && pages.length < CHAIN_MAX_PAGES", "while (pages.length < CHAIN_MAX_PAGES"]]],
  ["no page ceiling", [["pages[pages.length - 1].length >= CHAIN_PAGE_SIZE && pages.length < CHAIN_MAX_PAGES && ", "pages[pages.length - 1].length >= CHAIN_PAGE_SIZE && "]]],
  ["a repeated first page ends the read", [["    if (next === 2 && rows.length && mergeChainPages([first, rows]).duplicates === rows.length) continue;\n", ""]]],
  ["a failed page fails the name", [["try { rows = await readPage(next); } catch { break; }", "rows = await readPage(next);"]]],
  ["the wait oversleeps the window", [["await sleep(Math.min(act.waitMs, PRECLOSE_BEAT_MS));", "await sleep(act.waitMs + 3600000);"]]],
  ["an empty universe is called done", [["  if (!stored.length) return { status: \"failed\", why: \"the stored universe could not be read\", day };\n", ""]]],
  ["a fixture refusal counted as one failed name", [["        if (error && error.fixtureLeak) throw error;\n", ""]]],
  ["names still in the universe retired", [["&& !wanted.has(key)).sort()", "&& wanted.has(key)).sort()"]]],
  ["keys of other kinds retired", [["key.startsWith(QUOTES_KIND + \":\") && ", ""]]],
  ["no ceiling on retiring", [[".sort().slice(0, PRECLOSE_RETIRE_MAX);", ".sort();"]]],
  ["a refused retire counted", [["if (gone && gone.ok) out.retired++;", "out.retired++;"]]],
  ["a fixture run leaves its bodies unmarked", [["rows: chain.rows, fixture });", "rows: chain.rows });"]]],
  ["done whatever was written", [["out.done = (out.already + out.written) / names.length >= PRECLOSE.DONE_SHARE;", "out.done = true;"]]],
  ["today's screener names ignored", [["const names = orderNames({ funds, today, stored });", "const names = orderNames({ funds, today: null, stored });"]]],
  ["the carded funds not read", [["const names = orderNames({ funds, today, stored });", "const names = orderNames({ today, stored });"]]],
  ["a failed screener read fails the run", [["try { today = await readToday(day); } catch { today = null; }", "today = await readToday(day);"]]],
  ["the screener asked for no day", [["today = await readToday(day);", "today = await readToday();"]]],
  ["the line forgets the funds", [["(out.funds ? `, ${out.funds} carded fund(s) first` : \"\")", "\"\""]]],
];
const SECTION_PATH = "scripts/flows-nightly/sections/preclose.mjs";
const SECTION_PLANTS = [
  ["the funds' quotes loaded in shadow mode", [["    if (mode !== \"cards\") return { bodies: new Map(), whyOf: new Map(), closeMs };\n", ""]]],
  ["a key listed for another session read", [["    else if (row.sessionDate !== sessionDate) { no(\"session\"); whyOf.set(ticker, \"absent\"); }\n", ""]]],
  ["a failed listing reads every key", [["  if (!keys) {\n    no(\"list-failed\", tickers.length);\n    for (const ticker of tickers) whyOf.set(ticker, \"none\");\n    return { bodies, why, listed: null, whyOf };\n  }\n", "  if (!keys) no(\"list-failed\", tickers.length);\n"], ["const row = keys[quotesKey(ticker)];", "const row = keys ? keys[quotesKey(ticker)] : { present: true, sessionDate };"]]],
  ["a failed read called a refusal of the body", [["if (!got || got.failed) { no(\"read-failed\"); whyOf.set(ticker, \"unusable\"); return; }", "if (!got) { no(\"read-failed\"); whyOf.set(ticker, \"unusable\"); return; }"]]],
  ["a thin snapshot used", [["if (!out.usable) { thin++; thinned.add(ticker); continue; }", "if (!out.usable) { thin++; thinned.add(ticker); }"]]],
  ["a body the leaf refused held", [["if (verdict.ok) bodies.set(ticker, got.payload);\n    else { no(verdict.why); whyOf.set(ticker, \"unusable\"); }", "bodies.set(ticker, got.payload);"]]],
  ["a name not listed given no reason", [["{ no(\"absent\"); whyOf.set(ticker, \"absent\"); }", "no(\"absent\");"]]],
  ["a refused body called absent", [["else { no(verdict.why); whyOf.set(ticker, \"unusable\"); }", "else { no(verdict.why); whyOf.set(ticker, \"absent\"); }"]]],
  ["the read time not kept", [["    at.set(ticker, body.generatedAt);\n", ""]]],
  ["a thin name not named", [["thin++; thinned.add(ticker); continue;", "thin++; continue;"]]],
];

const KEEP_PLANTS = [
  ["the earlier session is not kept", [["return session ? env.DB.prepare(KEEP_PREVIOUS_SQL)", "return null && session ? env.DB.prepare(KEEP_PREVIOUS_SQL)"]]],
  ["a second read of one session becomes its own past", [["'$.sessionDate') < ?3", "'$.sessionDate') <= ?3"]]],
  ["an older body pushes the kept copy out", [["'$.sessionDate') < ?3", "'$.sessionDate') <> ?3"]]],
  ["every key is kept twice", [["const m = /^quotes:(.+)$/.exec(key);", "const m = /^[a-z-]+:(.+)$/.exec(key);"]]],
  ["the copy outlives its name", [["env.DB.prepare(DELETE_QUOTES_SQL).bind(key, quotesPrevKey(ticker))", "env.DB.prepare(DELETE_SQL).bind(key)"]]],
  ["the copy is written after the row it copies", [["else if (kept) await env.DB.batch([kept, upsert]);", "else if (kept) await env.DB.batch([upsert, kept]);"]]],
  ["two trips for one write", [["else if (kept) await env.DB.batch([kept, upsert]);", "else if (kept) { await kept.run(); await upsert.run(); }"]]],
  ["the door counts the copy as the row", [["done[kept && !landing ? 1 : 0]", "done[0]"]]],
  ["the batch forgets the copy", [["group.flatMap((g) => (g.kept ? [g.kept, g.stmt] : [g.stmt]))", "group.map((g) => g.stmt)"]]],
  ["the batch counts the copy as the row", [["if (g.kept) i++; const own = done && done[i++];", "const own = done && done[i++]; if (g.kept) i++;"]]],
  ["the copies are not counted in a trip", [["const n = g.kept ? 2 : 1;", "const n = 1;"]]],
  ["the copy loses its session", [["SELECT ?2, payload, updated_at, chash, session, quality", "SELECT ?2, payload, updated_at, chash, NULL, quality"]]],
  ["a writer may post the copy", [["/^(card|card-x|hist|oracle|quotes|logo):/", "/^(card|card-x|hist|oracle|quotes|quotes-prev|logo):/"]]],
];
const DISPATCH_LEAF_PLANTS = [
  ["a dispatch long before the window", [["  if (nowMs < w.startMs - PRECLOSE.DISPATCH_FROM_MIN * 60000) return { due: false, why: \"before\", ...w };\n", ""]]],
  ["a dispatch once the window has nearly opened", [["  if (nowMs >= w.startMs - PRECLOSE.DISPATCH_UNTIL_MIN * 60000) return { due: false, why: \"late\", ...w };\n", ""]]],
  ["a dispatched session dispatched again", [["  if (dispatchedDay === day) return { due: false, why: \"dispatched\", ...w };\n", ""]]],
  ["unset means on", [["=== \"on\" ? \"on\" : \"off\"", "=== \"off\" ? \"off\" : \"on\""]]],
];
const WORKER_PATH = "shared/flows-live-worker.js";
const DISPATCH_WORKER_PLANTS = [
  ["the switch ignored", [["if (!env || !env.DB || !precloseDispatchOn(env)) return { skipped: \"off\" };", "if (!env || !env.DB) return { skipped: \"off\" };"]]],
  ["the store read on every firing", [["  const gate = precloseDispatchDue(at, memoizedClock(at));\n  if (!gate.due) return { due: false, why: gate.why };\n", ""]]],
  ["the recorded day ignored", [["clock ? clock.precloseDay : null", "null"]]],
  ["the day never recorded", [["recorded = await clockPatchStatement(env.DB, { precloseDay: due.day, precloseDispatchedAt: at }, at).run().then(() => true, () => false);", "recorded = true;"]]],
  ["a refused dispatch recorded as sent", [["  if (sent.sent) {\n    recorded", "  if (sent.sent || sent.why === \"refused\") {\n    recorded"]]],
  ["the nightly's workflow started", [["export const PRECLOSE_WORKFLOW = \"flows-preclose.yml\";", "export const PRECLOSE_WORKFLOW = \"flows-pipeline.yml\";"]]],
  ["a store that cannot be read stops the dispatch", [["  const clock = await readClock(env.DB);\n", "  const clock = normalizeClock(await env.DB.prepare(\"SELECT * FROM flows_clock WHERE id = 1\").first());\n"]]],
];

const SHOW = process.env.PRECLOSE_SHOW === "1";
const failedBy = (title, failures) => {
  if (SHOW) console.log(`  ${title}: ${failures.length} failed; first: ${failures[0] || "none"}`);
  return failures.length > 0;
};
eq(leafBattery(await loadMutated(LEAF_PATH, [])), [], "an unchanged copy of the leaf, loaded the way a planted build is, passes: a planted build fails for its own change");
eq(await legBattery(await loadMutated(LEG_PATH, [])), [], "so does an unchanged copy of the reader");
eq(await sectionBattery(await loadMutated(SECTION_PATH, [])), [], "and of the nightly's loader");
eq(storeBattery(await loadMutated("server/store.js", []), await loadMutated("shared/flows-door.js", [])), [], "and of the store and the door");
eq(await dispatchBattery(await loadMutated(LEAF_PATH, []), await loadMutated(WORKER_PATH, [])), [], "and of the dispatch's rule and the Worker's tick");

let planted = 0;
for (const [title, transforms] of LEAF_PLANTS) {
  const M = await loadMutated(LEAF_PATH, transforms);
  ok(failedBy(title, leafBattery(M)), `PLANTED, the leaf: ${title}; the battery fails it`);
  planted++;
}
for (const [title, transforms] of LEG_PLANTS) {
  const M = await loadMutated(LEG_PATH, transforms);
  ok(failedBy(title, await legBattery(M)), `PLANTED, the reader: ${title}; the battery fails it`);
  planted++;
}
for (const [title, transforms] of SECTION_PLANTS) {
  const M = await loadMutated(SECTION_PATH, transforms);
  ok(failedBy(title, await sectionBattery(M)), `PLANTED, the nightly's loader: ${title}; the battery fails it`);
  planted++;
}
eq(await keepBattery(await loadMutated("server/store.js", [])), [], "and of the store that keeps the session before");
for (const [title, transforms] of KEEP_PLANTS) {
  const M = await loadMutated("server/store.js", transforms);
  ok(failedBy(title, await keepBattery(M)), `PLANTED, the kept copy: ${title}; the battery fails it`);
  planted++;
}
for (const [title, transforms] of DISPATCH_LEAF_PLANTS) {
  const M = await loadMutated(LEAF_PATH, transforms);
  ok(failedBy(title, await dispatchBattery(M, LIVE)), `PLANTED, the dispatch rule: ${title}; the battery fails it`);
  planted++;
}
for (const [title, transforms] of DISPATCH_WORKER_PLANTS) {
  const M = await loadMutated(WORKER_PATH, transforms);
  ok(failedBy(title, await dispatchBattery(LEAF, M)), `PLANTED, the Worker's tick: ${title}; the battery fails it`);
  planted++;
}
{
  const S = await loadMutated("server/store.js", [["/^(card|card-x|hist|oracle|quotes|logo):/", "/^(card|card-x|hist|oracle|logo):/"]]);
  ok(storeBattery(S, DOOR).length > 0, "PLANTED, the door: the key grammar without the kind; the battery fails it");
  const L = await loadMutated("server/store.js", [["[\"card\", \"card-x\", \"hist\", \"oracle\", \"quotes\", \"logo\"]", "[\"card\", \"card-x\", \"hist\", \"oracle\", \"logo\"]"]]);
  ok(storeBattery(L, DOOR).length > 0, "PLANTED, the door: the listing without the kind; the battery fails it");
  const D = await loadMutated("shared/flows-door.js", [["    if (id === \"quotes\") quotesChecks(obj, structural);\n", ""]]);
  ok(storeBattery(STORE, D).length > 0, "PLANTED, the door: a quotes body never inspected; the battery fails it");
  const P = await loadMutated("shared/flows-door.js", [["/^(card-x|card|hist|oracle|quotes|logo):/.exec(text);", "/^(card-x|card|hist|oracle|logo):/.exec(text);"]]);
  ok(storeBattery(STORE, P).length > 0, "PLANTED, the door: a quotes key read as a view; the battery fails it");
  planted += 4;
}

console.log(`flows-preclose: ${checks} checks, ${RULES} rules in six batteries, ${planted} planted wrong builds each failed`);
