import { MEASURES, MEASURE_AT, KINDS, KIN, SCREEN_GROUPS, NOT_OFFERED, measureOf, sectorShort } from "./flows-screen-measures.js";
import { binAt, cellAt, inside, placeOf, snapAt, stepAt, ticksOf } from "./flows-screen-bins.js";
import {
  ABSENT, CLOSEST, NO_SECTOR, STRIDE, aloneIn, boundsOf, columnOf, compareScreens, extendScreen, failing, holds, joinUniverse, linkScreen, liveUniverse, makeRun, nearlyIn, openScreen, orderOf, profileOf, rowsOf,
  runScreen, unreported, valueless, withNames,
} from "./flows-screen.js";
import { filterId, mergeFilters, parseQuery, printFilter, printQuery, printRange, printValue, suggest, tailOf } from "./flows-screen-query.js";
import { NAMED_SCREENS } from "./flows-screen-named.js";
import { STAND, STAND_WHY, columnsFor, lookedAsk, needsLate, needsLinks, normalizeAsks, openAnswers, readDoc, readRule, settleAsk, strangerIn, viewAsk } from "./flows-standing.js";

export const screenKit = Object.freeze({
  MEASURES, MEASURE_AT, KINDS, KIN, SCREEN_GROUPS, NOT_OFFERED, NAMED_SCREENS, ABSENT, CLOSEST, NO_SECTOR, STRIDE,
  measureOf, sectorShort, binAt, cellAt, inside, placeOf, snapAt, stepAt, ticksOf,
  aloneIn, boundsOf, columnOf, compareScreens, extendScreen, failing, holds, joinUniverse, linkScreen, liveUniverse, makeRun, nearlyIn, openScreen, orderOf, profileOf, rowsOf, runScreen, unreported, valueless, withNames,
  filterId, mergeFilters, parseQuery, printFilter, printQuery, printRange, printValue, suggest, tailOf,
  standing: Object.freeze({ STAND, STAND_WHY, columnsFor, lookedAsk, needsLate, needsLinks, normalizeAsks, openAnswers, readDoc, readRule, settleAsk, strangerIn, viewAsk }),
  parts: {},
});

if (typeof window !== "undefined") window.FlowsUI = Object.freeze(Object.assign({}, window.FlowsUI, { screenKit }));
