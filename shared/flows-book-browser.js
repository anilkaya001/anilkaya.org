import { TICKER_RE } from "./flows-book-lex.js";
import { LINE_MAX, parseLine } from "./flows-book-parse.js";
import { printPosition, resolvePosition, withDate } from "./flows-book-dates.js";
import { BOOK_LIMITS, legCount, parseText, perShare, takeWithin } from "./flows-book-table.js";
import { BOOK_DOC, bookNamed, canHold, cleanName, dropPosition, emptyBooks, nameBook, openBooks, packBooks, positionFrom, putPosition, sameBooks, swapPosition } from "./flows-book-doc.js";
import {
  EVENT_WORDS, HOLD_WORDS, IDLE_SHORT, IDLE_WORDS, MARK_WORDS, MEASURE_WORDS, NOTE_WORDS, RANGE_ENDS, SAME_RANGE, WATCH_WORDS, about, answersOf, chanceSaid, closeSaid, datesAhead, drawn, drawnPair, endsSaid, isGuess, lawSaid, otherSaid, plain, rangeSaid, recordSaid, sayChange, sayCost, sayDate, sayDay, sayEvent, sayLegs, sayNear, sayNext, sayPosition, sayTook, sayWeekday, sayWhat, sayWhen, share, tailSaid, triedOf, unitOf, usd, usdTo, watchFirst, wholePercents,
} from "./flows-book-say.js";
import { quotesFor } from "./flows-book-quotes.js";
import { PICTURE, chanceAt, framesOf, lightOf, pastCount, placeWords, quantileAt, rangeAt, rangeOf, sliceOf, slicesOf, someClose, spreadLabels, tailAt, tailRange, ticksOf } from "./flows-book-picture.js";

export const bookKit = Object.freeze({
  TICKER_RE, LINE_MAX, parseLine, printPosition, resolvePosition, withDate, BOOK_LIMITS, legCount, parseText, perShare, takeWithin,
  BOOK_DOC, bookNamed, canHold, cleanName, dropPosition, emptyBooks, nameBook, openBooks, packBooks, positionFrom, putPosition, sameBooks, swapPosition,
  EVENT_WORDS, HOLD_WORDS, IDLE_SHORT, IDLE_WORDS, MARK_WORDS, MEASURE_WORDS, NOTE_WORDS, RANGE_ENDS, SAME_RANGE, WATCH_WORDS, about, answersOf, chanceSaid, closeSaid, datesAhead, drawn, drawnPair, endsSaid, isGuess, lawSaid, otherSaid, plain, rangeSaid, recordSaid, sayChange, sayCost, sayDate, sayDay, sayEvent, sayLegs, sayNear, sayNext, sayPosition, sayTook, sayWeekday, sayWhat, sayWhen, share, tailSaid, triedOf, unitOf, usd, usdTo, watchFirst, wholePercents, quotesFor,
  picture: Object.freeze({ PICTURE, chanceAt, framesOf, lightOf, pastCount, placeWords, quantileAt, rangeAt, rangeOf, sliceOf, slicesOf, someClose, spreadLabels, tailAt, tailRange, ticksOf }),
});

if (typeof window !== "undefined") window.FlowsUI = Object.freeze(Object.assign({}, window.FlowsUI, { bookKit }));
