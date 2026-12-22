export const STORY = Object.freeze({
  most: 3,
  turn: 0.1, dayTurn: 0.05, harder: 0.12,
  big: 0.35, windows: 3,
  busy: 2, quiet: 0.5,
  price: 0.01, priceShare: 0.2,
  short: 0.6, opening: 0.75, sweep: 0.75,
  tideSteps: 12, tideJump: 2, edge: 0.02,
});

const finite = (v) => typeof v === "number" && Number.isFinite(v);
const clamp = (v) => Math.max(0, Math.min(1, v));

const sideOf = (share, margin) => (!finite(share) ? null : share >= 0.5 + margin ? 1 : share <= 0.5 - margin ? -1 : 0);
const own = (side, share) => (side > 0 ? share : 1 - share);

export function tideRead(tide, fromMs, toMs) {
  const t = tide && Array.isArray(tide.t) ? tide.t : [], net = tide && Array.isArray(tide.net) ? tide.net : [];
  const pts = [];
  for (let i = 0; i < Math.min(t.length, net.length); i++) {
    const at = Date.parse(t[i]);
    if (Number.isFinite(at) && finite(net[i]) && at <= toMs && (!pts.length || at > pts[pts.length - 1].at)) pts.push({ at, net: net[i] });
  }
  if (pts.length < STORY.tideSteps) return null;
  const last = pts[pts.length - 1];
  if (toMs - last.at > 15 * 60000) return null;
  const before = pts.filter((p) => p.at <= Math.max(fromMs, pts[0].at));
  const from = before[before.length - 1];
  if (!from || last.at <= from.at) return null;
  const lag = pts.indexOf(last) - pts.indexOf(from);
  const moves = [];
  for (let i = lag; i < pts.length; i++) moves.push(Math.abs(pts[i].net - pts[i - lag].net));
  const sorted = moves.slice().sort((a, b) => a - b);
  const usual = sorted.length % 2 ? sorted[(sorted.length - 1) / 2] : (sorted[sorted.length / 2 - 1] + sorted[sorted.length / 2]) / 2;
  const nets = pts.map((p) => p.net), hi = Math.max(...nets), lo = Math.min(...nets);
  const span = hi - lo;
  return {
    net: last.net, move: last.net - from.net, usual, ratio: usual > 0 ? Math.abs(last.net - from.net) / usual : null,
    edge: span > 0 && last.net - lo <= STORY.edge * span ? "low" : span > 0 && hi - last.net <= STORY.edge * span ? "high" : null,
  };
}

export function findingsOf(read) {
  const out = [];
  const add = (id, weight) => out.push({ id, weight: clamp(weight) });
  const mass = Math.min(1, read.windows / STORY.windows) * (finite(read.pace) ? Math.min(1, 0.4 + read.pace) : 1);
  const s = read.lean, d = read.dayLean;
  const side = sideOf(s, STORY.turn), day = sideOf(d, STORY.dayTurn);
  if (side && day && side !== day) add("turn", (0.55 + Math.abs(s - 0.5) * 0.6 + Math.abs(d - 0.5) * 0.4) * mass);
  else if (side && day && side === day && own(side, s) - own(side, d) >= STORY.harder) add("harder", (0.3 + own(side, s) - own(side, d)) * mass);
  else if (side) add("lean", (0.25 + Math.abs(s - 0.5) * 0.3) * mass);
  else if (sideOf(s, STORY.turn) === 0) add("even", 0.1);
  const t = read.tide;
  if (t && t.edge) add("edge", 0.6 + (finite(t.ratio) ? Math.min(0.2, t.ratio * 0.05) : 0));
  else if (t && finite(t.ratio) && t.ratio >= STORY.tideJump) add("tide", 0.45 + Math.min(0.35, (t.ratio - STORY.tideJump) * 0.1));
  if (read.windows === 1) add("only", 0.34);
  else if (read.windows >= STORY.windows && finite(read.bigShare) && read.bigShare >= STORY.big) add("one", 0.3 + read.bigShare * 0.4);
  if (finite(read.pace) && read.pace >= STORY.busy) add("busy", 0.4 + Math.min(0.3, (read.pace - STORY.busy) * 0.08));
  else if (finite(read.pace) && read.pace <= STORY.quiet) add("quiet", 0.35 + (STORY.quiet - read.pace) * 0.3);
  if (read.price) add("price", (0.42 + Math.min(0.25, Math.abs(read.price.move) * 4)) * Math.min(1, 0.5 + mass / 2));
  if (read.windows > 1 && finite(read.short) && read.short >= STORY.short) add("short", 0.2 + (read.short - STORY.short) * 0.5);
  if (read.windows > 1 && finite(read.opening) && read.opening >= STORY.opening) add("opening", 0.18 + (read.opening - STORY.opening) * 0.5);
  if (read.windows > 1 && finite(read.sweep) && read.sweep >= STORY.sweep) add("sweep", 0.16 + (read.sweep - STORY.sweep) * 0.5);
  return out.sort((a, b) => b.weight - a.weight || (a.id < b.id ? -1 : 1)).slice(0, STORY.most);
}
