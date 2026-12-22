import { marketBody } from "../../server/market-read.js";
import { buildMarketDossier } from "../../shared/flows-market-dossier.js";
import { liveMarket } from "../../shared/flows-market-live.js";
import { marketFallback } from "../../shared/flows-market-reading.js";
import { heldThemes } from "../../shared/flows-market-themes.js";
import { marketWorld } from "./market-worlds.mjs";

export const TOLD = Object.freeze({
  sector: Object.freeze({ seed: 31, index: 1.4, up: 0.66, tide: 0.7, realised: 0.31, sectors: Object.freeze({ Technology: Object.freeze({ move: 0.024, net: -1.4e8 }), Energy: Object.freeze({ move: -0.012, net: 3e7 }) }) }),
  narrow: Object.freeze({ index: 1.3, up: 0.36, tide: 0.6, big: Object.freeze({ move: 0.03, cap: 0.3 }), iv: 0.1 }),
  funds: Object.freeze({ seed: 11, index: 1.3, up: 0.72, tide: 0.62, iv: -0.1, funds: Object.freeze({ SPY: Object.freeze({ sum: -2.36e10, below: 0.02, last: -1.4e9 }) }) }),
  duet: Object.freeze({ seed: 5, index: -2.2, up: 0.46, tide: 0.03, iv: 0.2 }),
  quiet: Object.freeze({ seed: 7, index: 0.3, spy: 0.3, up: 0.55, tide: 0.44, iv: 0.1, drop: Object.freeze(["macro", "events"]) }),
});

const dossierOf = (spec, session) => buildMarketDossier(marketWorld({ ...spec, session }).input, { session });
export const readingFrom = (dossier) => marketFallback(dossier, heldThemes(dossier));
export const nightReading = (session, spec = TOLD.sector) => readingFrom(dossierOf(spec, session));
export const bodyOf = (reading, at, mode = "rule") => marketBody({ ideas: JSON.stringify(reading), generated_at: new Date(at).toISOString(), model: reading.model || null }, { mode });

export function runningReading(world, spec = TOLD.sector) {
  const night = dossierOf(spec, world.last), { strips, market, vol, breadth, alerts, funds } = world.live;
  return readingFrom(liveMarket(night, { strips, market, vol, breadth, alerts, funds }, { session: world.session, slot: "mid", now: world.now, generatedAt: new Date(world.now).toISOString() }));
}
