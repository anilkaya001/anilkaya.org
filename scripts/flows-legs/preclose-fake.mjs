import { sessionClose } from "../../shared/flows-freshness.js";
import { PRECLOSE } from "../../shared/flows-preclose.js";
import { DRY_SESSION_DATE, fakeChain } from "../flows-nightly/fixtures.mjs";
import { touch } from "./taint.mjs";

export const FAKE_PRECLOSE_NAMES = Object.freeze(["SYX001", "SYX002", "SYX003", "SYX004", "SYX005", "SYX006"]);

export function fakePrecloseDeps() {
  touch("fakePrecloseDeps");
  const closeMs = sessionClose(DRY_SESSION_DATE);
  let at = closeMs - (PRECLOSE.LEAD_MIN + 30) * 60000;
  const spot = (ticker) => 40 + 15 * FAKE_PRECLOSE_NAMES.indexOf(ticker);
  return {
    fixture: true,
    now: () => at,
    sleep: async (ms) => { at += ms; },
    readUniverse: async () => ({ t: FAKE_PRECLOSE_NAMES.slice() }),
    listQuotes: async () => new Map([["quotes:SYX006", DRY_SESSION_DATE], ["quotes:GONE1", "2026-08-21"]]),
    uw: async (path, params = {}) => {
      at += 400;
      const ticker = path.split("/")[3];
      const index = FAKE_PRECLOSE_NAMES.indexOf(ticker);
      if (path.endsWith("/stock-state")) {
        return { close: spot(ticker), market_time: index === 4 ? "po" : "r", tape_time: new Date(at).toISOString() };
      }
      return fakeChain(ticker, spot(ticker), 9100 + index, { wide: index === 0, page: params.page || 0 });
    },
  };
}
