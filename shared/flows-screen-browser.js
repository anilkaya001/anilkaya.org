import { MEASURES, MEASURE_AT, KINDS, KIN, SCREEN_GROUPS, NOT_OFFERED, measureOf, sectorShort } from "./flows-screen-measures.js";
import { binAt, cellAt, placeOf, snapAt, stepAt, ticksOf } from "./flows-screen-bins.js";
import {
  ABSENT, NO_SECTOR, STRIDE, boundsOf, columnOf, failing, holds, linkScreen, makeRun, middleOf, nearRows, openScreen, orderOf, profileOf, rowsOf, runScreen, withNames,
} from "./flows-screen.js";
import { filterId, mergeFilters, parseQuery, printFilter, printQuery, printRange, printValue, suggest, tailOf } from "./flows-screen-query.js";
import { NAMED_SCREENS } from "./flows-screen-named.js";

export const screenKit = Object.freeze({
  MEASURES, MEASURE_AT, KINDS, KIN, SCREEN_GROUPS, NOT_OFFERED, NAMED_SCREENS, ABSENT, NO_SECTOR, STRIDE,
  measureOf, sectorShort, binAt, cellAt, placeOf, snapAt, stepAt, ticksOf,
  boundsOf, columnOf, failing, holds, linkScreen, makeRun, middleOf, nearRows, openScreen, orderOf, profileOf, rowsOf, runScreen, withNames,
  filterId, mergeFilters, parseQuery, printFilter, printQuery, printRange, printValue, suggest, tailOf,
  parts: {},
});

if (typeof window !== "undefined") window.FlowsUI = Object.freeze(Object.assign({}, window.FlowsUI, { screenKit }));
