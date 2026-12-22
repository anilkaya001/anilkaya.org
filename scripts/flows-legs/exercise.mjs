import { createHash } from "node:crypto";
import { widthOfForward, withoutExercise } from "../../shared/flows-quant-exercise.js";
import { FLOOR_FUNDS } from "../../shared/flows-floor-funds.js";

export const exerciseMode = (value) => (typeof value === "string" && value.trim().toLowerCase() === "on" ? "on" : "off");

const AT_EXPIRY = new Set(FLOOR_FUNDS.other["Index options"]);
const told = (v) => (typeof v === "number" ? v : NaN);

function chainKey(rows, { S, T, r, forward, first }) {
  const f = forward(rows) || {}, nums = [S, T, r, told(f.F), told(f.D), ...(first ? [first.F, first.T, widthOfForward(first.rows)] : [])];
  for (const row of rows) nums.push(row.K, row.type === "C" ? 1 : 0, told(row.bid), told(row.ask));
  return createHash("sha1").update(Float64Array.from(nums)).digest("base64");
}

export function exerciseKeeper(solve = withoutExercise) {
  const held = new Map(), tally = { chains: 0, again: 0, failed: 0, ms: 0 };
  return {
    tally,
    take(rows, at) {
      const key = chainKey(rows, at), kept = held.get(key);
      if (kept) { tally.again++; return rows.map((row, i) => (kept[i] > 0 ? { ...row, eep: kept[i] } : row)); }
      const from = process.cpuUsage();
      let got;
      try { got = solve(rows, at); } catch { tally.failed++; got = rows; }
      const used = process.cpuUsage(from);
      tally.ms += (used.user + used.system) / 1000;
      tally.chains++;
      held.set(key, Float64Array.from(got, (row) => (row.eep > 0 ? row.eep : 0)));
      return got;
    },
  };
}

const KEEPER = exerciseKeeper();

export const exerciseSolver = (mode, ticker) => (exerciseMode(mode) === "on" && !AT_EXPIRY.has(ticker) ? KEEPER.take : null);
export const exerciseCost = () => ({ ...KEEPER.tally });
export const exerciseLine = (mode, cost = exerciseCost()) => `  early exercise (${exerciseMode(mode)}): taken off the quotes of ${cost.chains} expiry chain(s), ${Math.round(cost.ms)}ms of CPU, ${cost.failed} failed and read as quoted`;
