import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import * as LEAF from "../shared/flows-field-layout.js";
import { fieldWorld, rng } from "./lib/field-world.mjs";
import { cpuNow, referenceKernel } from "./lib/cpu-budget.mjs";
import { loadMutated } from "./truth/mutants.mjs";

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
let checks = 0;
const ok = (c, m) => { assert.ok(c, m); checks++; };
const eq = (a, b, m) => { assert.deepEqual(a, b, m); checks++; };

const RING = ["Technology", "Communication Services", "Consumer Cyclical", "Industrials", "Basic Materials", "Energy", "Utilities", "Real Estate", "Financial Services", "Healthcare", "Consumer Defensive"];
const DIGITS = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_";
const WORLDS = [fieldWorld(), fieldWorld({ seed: 11 }), fieldWorld({ seed: 12, n: 797 })];
const input = (w) => ({ relations: w.relations, universe: w.universe });

function read(P) {
  const spot = (text) => Array.from({ length: P.n }, (_, i) => [0, 1].map((q) => ((DIGITS.indexOf(text[i * 4 + q * 2]) * 64 + DIGITS.indexOf(text[i * 4 + q * 2 + 1])) - 2048) / P.unit));
  const links = (text) => {
    const pairs = [];
    let p = 0;
    for (let i = 0; i < P.n; i++) {
      const c = DIGITS.indexOf(text[p++]);
      for (let k = 0; k < c; k++, p += 3) { const v = DIGITS.indexOf(text[p]) * 4096 + DIGITS.indexOf(text[p + 1]) * 64 + DIGITS.indexOf(text[p + 2]); pairs.push([i, Math.floor(v / 101), v % 101]); }
    }
    return { pairs, end: p === text.length };
  }, near = links(P.pairs), far = links(P.apart);
  return { wide: spot(P.wide), tall: spot(P.tall), pairs: near.pairs, apart: far.pairs, end: near.end && far.end };
}

const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
function nearShare(P, own, spots, k = 12, only = null) {
  let hits = 0, all = 0;
  own.forEach((list, i) => {
    if (!list.length || (only && !only.has(i))) return;
    const near = new Set(spots.map((s, j) => [j === i ? Infinity : dist(s, spots[i]), j]).sort((a, b) => a[0] - b[0] || a[1] - b[1]).slice(0, k).map(([, j]) => j));
    for (const j of list) { all++; if (near.has(j)) hits++; }
  });
  return hits / all;
}
function spearman(x, y) {
  const rank = (v) => { const s = v.map((q, i) => [q, i]).sort((a, b) => a[0] - b[0]), r = new Array(v.length); for (let i = 0; i < s.length;) { let j = i; while (j + 1 < s.length && s[j + 1][0] === s[i][0]) j++; for (let q = i; q <= j; q++) r[s[q][1]] = (i + j) / 2 + 1; i = j + 1; } return r; };
  const a = rank(x), b = rank(y), n = x.length, ma = a.reduce((s, v) => s + v, 0) / n, mb = b.reduce((s, v) => s + v, 0) / n;
  let ab = 0, aa = 0, bb = 0;
  for (let i = 0; i < n; i++) { ab += (a[i] - ma) * (b[i] - mb); aa += (a[i] - ma) ** 2; bb += (b[i] - mb) ** 2; }
  return ab / Math.sqrt(aa * bb);
}
function ownPartners(P, pairs) {
  const own = Array.from({ length: P.n }, () => []);
  for (const [a, b, r] of pairs) { own[a].push([b, r]); own[b].push([a, r]); }
  return own.map((l) => l.sort((x, y) => y[1] - x[1] || x[0] - y[0]).slice(0, 5).map(([j]) => j));
}
const clockwise = (x, y) => (Math.atan2(x, -y) * 180 / Math.PI + 360) % 360;
const ARC = LEAF.FIELD_ARC.map(([x, y]) => clockwise(x, y));
const inArc = (s, x, y, slack = 1e-6) => { const a = ARC[s], b = ARC[(s + 1) % 11], q = clockwise(x, y), span = (b - a + 360) % 360, d = (q - a + 360) % 360; return d <= span + slack || 360 - d <= slack; };
const homeShare = (P, spots, [A, B]) => { let home = 0, all = 0; P.s.forEach((s, i) => { if (s < 0) return; all++; if (inArc(s, spots[i][0] / A, spots[i][1] / B)) home++; }); return home / all; };

const VIEWS = [["2560x1440", "wide", 1.62], ["1440x900", "wide", 0.87], ["1024x768", "wide", 0.69], ["390x844", "tall", 0.44]], PIXEL = { wide: 1.35, tall: 1.05 };

function inspect(F, worlds = WORLDS) {
  const faults = [];
  let count = 0;
  const say = (c, m) => { count++; if (!c) faults.push(m); };
  const built = worlds.map((w) => F.buildField(input(w)));
  built.forEach((P, w) => {
    if (P.status !== "ok") { faults.push("a good world is " + P.status); return; }
    const seen = read(P), rel = worlds[w].relations;
    say(seen.end && P.n === P.t.length && [P.s, P.g, P.r, P.bm, P.r2].every((c) => c.length === P.n), "columns of one length");
    say(P.t.every((t, i) => i === 0 || P.t[i - 1] < t), "names in ticker order");
    say(JSON.stringify(P.sectors) === JSON.stringify(RING), "the ring's order is the published one");
    const wanted = new Map();
    rel.p.forEach((flat, a) => { for (let k = 0; k < flat.length; k += 2) { const x = P.t.indexOf(rel.t[a]), y = P.t.indexOf(rel.t[flat[k]]); wanted.set(Math.min(x, y) + "|" + Math.max(x, y), flat[k + 1]); } });
    say(seen.pairs.length === wanted.size && seen.pairs.every(([a, b, r]) => wanted.get(a + "|" + b) === r), "the packed pairs are the stored relations");
    const against = new Map();
    rel.a.forEach((flat, a) => { for (let k = 0; k < flat.length; k += 2) { const x = P.t.indexOf(rel.t[a]), y = P.t.indexOf(rel.t[flat[k]]); against.set(Math.min(x, y) + "|" + Math.max(x, y), -flat[k + 1]); } });
    say(against.size > 60 && seen.apart.length === against.size && seen.apart.every(([a, b, r]) => against.get(a + "|" + b) === r) && P.truth.apart === against.size, "the packed opposites are the stored ones");
    const own = ownPartners(P, seen.pairs), cap = new Map(worlds[w].universe.t.map((t, i) => [t, worlds[w].universe.cols.mcap[i]])), top = Math.max(...cap.values());
    say(P.t.every((t, i) => { const want = Math.max(2.4, 30 * Math.sqrt((cap.get(t) || 0) / top)); return P.r[i] / 10 <= want + 1e-9 && (P.basis.cut > 0 || P.r[i] / 10 > want - 0.1001); }), "a radius is the root of market value on one scale");
    for (const shape of ["wide", "tall"]) {
      const spots = seen[shape], [A, B] = P.shapes[shape];
      say(spots.every(([x, y]) => Math.abs(x) <= A * 1.051 && Math.abs(y) <= B * 1.051), shape + ": every light on the plane");
      let touch = 0;
      for (let i = 0; i < P.n; i++) for (let j = i + 1; j < P.n; j++) if (Math.abs(spots[i][0] - spots[j][0]) < 61 && dist(spots[i], spots[j]) < (P.r[i] + P.r[j]) / 10 - 1e-9) touch++;
      say(touch === 0, shape + ": no two discs overlap, " + touch + " do");
      for (const [name, form, scale] of VIEWS) {
        if (form !== shape) continue;
        let near = 0;
        for (let i = 0; i < P.n; i++) for (let j = i + 1; j < P.n; j++) { const need = Math.max(PIXEL[shape], P.r[i] / 10 * scale) + Math.max(PIXEL[shape], P.r[j] / 10 * scale); if (Math.abs(spots[i][0] - spots[j][0]) * scale < need && dist(spots[i], spots[j]) * scale < need - 0.35) near++; }
        say(near === 0, name + ": no two drawn discs overlap at the opening zoom, " + near + " do");
      }
      const mean = RING.map((_, s) => { let x = 0, y = 0, c = 0; P.s.forEach((q, i) => { if (q === s) { x += spots[i][0] / A; y += spots[i][1] / B; c++; } }); return c ? [x / c, y / c, s] : null; }).filter(Boolean);
      say(mean.every(([x, y, s]) => inArc(s, x, y, P.s.filter((q) => q === s).length < 40 ? 10 : 1e-6)), shape + ": each sector's names centre on its own arc, a small sector's within ten degrees of it");
      const turn = mean.filter(([, , s]) => P.s.filter((q) => q === s).length >= 40).map(([x, y]) => (clockwise(x, y) + 40) % 360);
      say(turn.every((a, i) => i === 0 || a > turn[i - 1]), shape + ": the sectors follow the ring clockwise from the top");
      const met = seen.apart.filter(([a, b]) => dist(spots[a], spots[b]) < 0.05 * 2 * A).length, big = new Set(P.t.map((t, i) => i).filter((i) => cap.get(P.t[i]) > 0).sort((a, b) => cap.get(P.t[b]) - cap.get(P.t[a]) || a - b).slice(0, 50)), lead = nearShare(P, own, spots, 12, big);
      say(P.truth[shape].met === met && met <= seen.apart.length * 0.01, shape + ": names that move against each other stand apart, " + met + " of " + seen.apart.length + " within a twentieth of the width");
      say(Math.abs(P.truth[shape].top - lead) <= 0.0051 && P.truth.largest === 50, shape + ": the published share of the fifty largest is the measured one: " + P.truth[shape].top + " " + lead.toFixed(4));
      const T = P.truth[shape], near = nearShare(P, own, spots), order = spearman(seen.pairs.map(([a, b]) => dist(spots[a], spots[b])), seen.pairs.map(([, , r]) => Math.sqrt(2 * (1 - r / 100)))), home = homeShare(P, spots, [A, B]);
      say(Math.abs(T.near - near) <= 0.0021 && Math.abs(T.order - order) <= 0.0006 && Math.abs(T.home - home) <= 0.0021, shape + ": the published truth is the measured one: " + [T.near, near, T.order, order, T.home, home].map((v) => v.toFixed(4)).join(" "));
      const R = rng(5), any = P.t.map(() => { for (;;) { const x = R() * 2 - 1, y = R() * 2 - 1; if (x * x + y * y < 1) return [x * A, y * B]; } }), chance = nearShare(P, own, any);
      const alone = P.s.map((s) => { const a = (s < 0 ? R() * 360 : ARC[s] + ((ARC[(s + 1) % 11] - ARC[s] + 360) % 360) * R()) * Math.PI / 180, r = Math.sqrt(0.03 + 0.9 * R()); return [Math.sin(a) * r * A, -Math.cos(a) * r * B]; }), sectors = nearShare(P, own, alone);
      say(chance < 12 / (P.n - 1) * 1.4 && Math.abs(P.truth.chance - 12 / (P.n - 1)) < 0.001, shape + ": a random placement finds " + (chance * 100).toFixed(1) + "%");
      const size = RING.map((_, s) => P.s.filter((q) => q === s).length), exact = own.reduce((a, l, i) => a + l.filter((j) => P.s[i] >= 0 && P.s[j] === P.s[i]).length * (P.s[i] >= 0 ? Math.min(1, 12 / (size[P.s[i]] - 1)) : 0), 0) / own.reduce((a, l) => a + l.length, 0);
      say(Math.abs(P.truth.sector - exact) < 0.0006 && P.truth.sector > sectors - 0.02 && P.truth.sector < sectors + 0.08, shape + ": sectors alone would reach " + P.truth.sector + ": " + exact.toFixed(3) + ", dealt out " + sectors.toFixed(3));
      say(near >= 0.63 && near > sectors * 3 && sectors > chance, shape + ": near " + near.toFixed(3) + " against " + sectors.toFixed(3) + " for sectors alone");
      say(order >= 0.6, shape + ": rank agreement " + order.toFixed(3));
      say(home >= 0.6, shape + ": home " + home.toFixed(3));
      const lone = own.map((l, i) => (l.length ? -1 : i)).filter((i) => i >= 0 && P.s[i] >= 0);
      say(lone.length >= 8 && lone.every((i) => Math.hypot(spots[i][0] / A, spots[i][1] / B) > 0.84 && inArc(P.s[i], spots[i][0] / A, spots[i][1] / B, 2)), shape + ": a name with no relation sits at its sector's edge");
      const depth = lone.map((i) => Math.hypot(spots[i][0] / A, spots[i][1] / B)).sort((a, b) => a - b);
      say(depth[depth.length - 1] - depth[0] > 0.04, shape + ": lone names stand at depths of their own, never on a ruled line: " + (depth[depth.length - 1] - depth[0]).toFixed(3));
    }
    const lead = rel.groups.slice(0, 6).every((g) => { const own2 = g.m.map((i) => rel.t[i]).sort((a, b) => (cap.get(b) || 0) - (cap.get(a) || 0) || (a < b ? -1 : 1)), mine = P.groups.find((q) => q.n === g.m.length && q.a === own2[0] && q.b === own2[1]); return Boolean(mine) && g.m.every((i) => P.groups[P.g[P.t.indexOf(rel.t[i])]] === mine); });
    say(lead, "a group is named by its two largest members by market value");
    say(F.fieldBytes(P) < 45 * 1024, "under 45 KB: " + F.fieldBytes(P));
  });
  const [first] = worlds, text = JSON.stringify(built[0]);
  say(JSON.stringify(F.buildField(structuredClone(input(first)))) === text, "the same input gives the same bytes");
  say(JSON.stringify(F.buildField(shuffled(first, 3))) === text, "the order the rows are stored in changes nothing");
  let P = built[0], own = first;
  for (let k = 0; k < (worlds.length > 1 ? 6 : 1); k++) {
    own = nights(own, 99 + k);
    const Q = F.buildField({ ...own, prior: P }), at = new Map(Q.t.map((t, i) => [t, i])), a = read(P), b = read(Q);
    for (const shape of ["wide", "tall"]) {
      const names = P.t.filter((t) => at.has(t)), was = names.map((t) => a[shape][P.t.indexOf(t)]), is = names.map((t) => b[shape][at.get(t)]), moves = names.map((_, i) => dist(was[i], is[i]) / (2 * P.shapes[shape][0])).sort((x, y) => x - y), N = Q.night && Q.night[shape];
      say(moves[moves.length - 1] <= 0.02, shape + ": no name moves past a fiftieth of the width in a night: " + (moves[moves.length - 1] * 100).toFixed(2) + "%");
      say(N && Math.abs(N.mid - moves[Math.floor(moves.length * 0.5)]) < 6e-5 && Math.abs(N.far - moves[Math.floor(moves.length * 0.99)]) < 6e-5 && Q.night.fresh === Q.n - names.length && Q.night.from === P.sessionDate, shape + ": the night's drift is published as measured: " + JSON.stringify(N));
      if (k % 3 === 0) { const twelve = (spots) => spots.map((s, i) => new Set(spots.map((q, j) => [j === i ? Infinity : dist(s, q), j]).sort((x, y) => x[0] - y[0] || x[1] - y[1]).slice(0, 12).map((e) => e[1]))), before = twelve(was), after = twelve(is), kept = after.reduce((s, set, i) => s + [...set].filter((j) => before[i].has(j)).length, 0) / (names.length * 12); say(N && Math.abs(N.kept - kept) < 0.002 && kept > 0.72, shape + ": and most of a name's twelve neighbours are still its neighbours: " + kept.toFixed(3)); }
    }
    P = Q;
  }
  const again = F.buildField(own), rolled = P.truth, anew = again.truth;
  for (const shape of ["wide", "tall"]) say(rolled[shape].near >= anew[shape].near - 0.05, shape + ": nights on, the map is as true as one drawn afresh: " + rolled[shape].near + " against " + anew[shape].near);
  say(JSON.stringify(F.buildField({ ...own, prior: { ...P, v: 1 } })) === JSON.stringify(again) && JSON.stringify(F.buildField({ ...own, prior: "x" })) === JSON.stringify(again), "a row of another version, or none, starts the map afresh");
  return { faults, built, count };
}

function shuffled(w, seed) {
  const R = rng(seed), mix = (n) => { const o = Array.from({ length: n }, (_, i) => i); for (let i = n - 1; i > 0; i--) { const j = Math.floor(R() * (i + 1)); [o[i], o[j]] = [o[j], o[i]]; } return o; };
  const rel = w.relations, uni = w.universe, o = mix(rel.t.length), back = new Array(o.length);
  o.forEach((old, now) => { back[old] = now; });
  const u = mix(uni.t.length), take = (c) => u.map((i) => c[i]);
  return {
    relations: { ...rel, t: o.map((i) => rel.t[i]), sec: o.map((i) => rel.sec[i]), bm: o.map((i) => rel.bm[i]), r2: o.map((i) => rel.r2[i]), p: o.map((i) => { const flat = rel.p[i], pairs = []; for (let k = 0; k < flat.length; k += 2) pairs.push([back[flat[k]], flat[k + 1]]); return pairs.reverse().flat(); }), a: o.map((i) => { const flat = rel.a[i], pairs = []; for (let k = 0; k < flat.length; k += 2) pairs.push([back[flat[k]], flat[k + 1]]); return pairs.reverse().flat(); }), groups: rel.groups.map((g) => ({ ...g, m: g.m.map((i) => back[i]).reverse() })).reverse() },
    universe: { ...uni, t: take(uni.t), sec: take(uni.sec), cols: Object.fromEntries(Object.entries(uni.cols).map(([k, c]) => [k, take(c)])) },
  };
}

function nights(w, seed) {
  const R = rng(seed), rel = structuredClone(w.relations), uni = structuredClone(w.universe);
  rel.p = rel.p.map((flat) => { const out = []; for (let k = 0; k < flat.length; k += 2) if (R() > 0.03) out.push(flat[k], Math.max(30, Math.min(99, flat[k + 1] + Math.round((R() + R() - 1) * 3)))); return out; });
  uni.cols.mcap = uni.cols.mcap.map((v) => (v === null ? null : Math.round(v * (1 + (R() - 0.5) * 0.04))));
  const day = new Date(Date.parse(rel.sessionDate + "T00:00:00Z") + 864e5).toISOString().slice(0, 10);
  rel.sessionDate = day;
  uni.sessionDate = day;
  uni.t[uni.t.length - 1 - (seed % 5)] = "SYN" + (100 + seed);
  return { relations: rel, universe: uni };
}

const { faults, built, count } = inspect(LEAF);
eq(faults, [], "THE LEAF ON THREE WORLDS of up to 850 names passes every check of this file");
checks += count - 1;
const [P] = built, S = read(P);
{
  const flat = await loadMutated("shared/flows-field-layout.js", [["Math.sqrt(r) * lightOf(Math.max(cap[ea[k]], cap[eb[k]]), max, limits)", "Math.sqrt(r)"]]), sum = (list, k) => list.reduce((a, p) => a + p.truth.wide[k] + p.truth.tall[k], 0) / (list.length * 2), plain = WORLDS.map((w) => flat.buildField(input(w)));
  ok(sum(built, "top") >= sum(built, "near") && sum(built, "top") > sum(plain, "top") + 0.01, "THE LARGEST NAMES: fifty of them stand by their partners at least as often as the map, and more often than if every pair pulled alike: " + [sum(built, "top"), sum(built, "near"), sum(plain, "top")].map((v) => v.toFixed(3)).join(" "));
}
console.log("  850 names: " + P.truth.pairs + " pairs, wide near " + P.truth.wide.near + " order " + P.truth.wide.order + " home " + P.truth.wide.home + ", tall near " + P.truth.tall.near + " order " + P.truth.tall.order + " home " + P.truth.tall.home + ", by chance " + P.truth.chance + ", " + LEAF.fieldBytes(P) + " bytes");

{
  const back = LEAF.readField(P);
  ok(["wide", "tall"].every((s) => S[s].every(([x, y], i) => back[s].x[i] === x && back[s].y[i] === y)), "READ BACK: readField gives the positions this file decodes");
  eq(back.pairs.map(([a, b, r]) => [a, b, Math.round(r * 100)]), S.pairs, "and the same pairs");
  for (const [values, width] of [[[0, 1, 63, 64, 4095], 2], [[0, 262143], 3], [[], 2]]) eq(LEAF.unpackInts(LEAF.packInts(values, width), width), values, "digits go and come back");
  for (const bad of [[-1], [4096], [1.5], [NaN]]) assert.throws(() => LEAF.packInts(bad, 2), RangeError);
  checks++;
  eq([LEAF.unpackInts("A", 2), LEAF.unpackInts("A!", 2), LEAF.unpackInts(null, 2), LEAF.unpackPairs("", 1), LEAF.unpackPairs("BAAA", 1).length, LEAF.unpackPairs("AA", 1)], [null, null, null, null, 1, null], "a text that is not the format is null, never a guess");
  eq(back.apart.map(([a, b, r]) => [a, b, Math.round(r * 100)]), S.apart, "and the same opposites");
  eq([LEAF.readField(null), LEAF.readField({ ...P, wide: P.wide.slice(4) }), LEAF.readField({ ...P, v: 1 }), LEAF.readField({ ...P, status: "pending" }), LEAF.readField({ ...P, apart: P.apart + "B" })], [null, null, null, null, null], "nor is a payload of another version or length read");
}

{
  const two = (r) => ({ relations: { status: "ok", sessionDate: "2026-12-18", t: ["SYA101", "SYA102"], sectors: ["Energy"], sec: [0, 0], bm: [100, 100], r2: [10, 10], p: r === null ? [[], []] : [[1, r], [0, r]], groups: [] }, universe: null });
  const gap = (r) => { const q = LEAF.readField(LEAF.buildField(two(r))); return Math.hypot(q.wide.x[0] - q.wide.x[1], q.wide.y[0] - q.wide.y[1]); };
  const line = [95, 80, 60, 40].map(gap);
  ok(line.every((d, i) => i === 0 || d >= line[i - 1] - 0.51) && gap(null) > line[0] * 2, "TWO NAMES: a closer correlation is a shorter distance: " + line.map((d) => d.toFixed(1)).join(" ") + ", with none " + gap(null).toFixed(1));
}

{
  const pend = LEAF.buildField({});
  eq([pend.status, pend.n, typeof pend.reason], ["pending", 0, "string"], "NOTHING STORED is pending with a reason");
  const only = LEAF.buildField({ universe: WORLDS[0].universe }), none = LEAF.buildField({ relations: { status: "thin" }, universe: WORLDS[0].universe });
  ok(only.status === "ok" && only.truth.pairs === 0 && only.truth.wide.near === null && /by sector alone/.test(only.reason), "with no relations the names stand by sector and the payload says so");
  eq(JSON.stringify(none.wide), JSON.stringify(only.wide), "a thin relations payload is no relations");
  const bare = LEAF.buildField({ relations: WORLDS[0].relations });
  ok(bare.status === "ok" && bare.size.max === null && bare.r.every((r) => r === 24), "with no universe every light has the one smallest size");
}

{
  const R = rng(77), junk = [null, undefined, "x", -1, 1e9, NaN, Infinity, [], {}, true, [null], { length: 5 }, "__proto__", "constructor"], pick = () => junk[Math.floor(R() * junk.length)];
  const base = fieldWorld({ n: 60, seed: 4 }), keep = Object.getOwnPropertyNames(Object.prototype).length;
  let odd = 0;
  for (let k = 0; k < 400; k++) {
    const rel = structuredClone(base.relations), uni = structuredClone(base.universe);
    for (let q = 0; q < 6; q++) {
      const side = R() < 0.5 ? rel : uni, own = Object.keys(side), name = own[Math.floor(R() * own.length)];
      if (Array.isArray(side[name]) && side[name].length && R() < 0.75) side[name][Math.floor(R() * side[name].length)] = pick(); else side[name] = pick();
      if (R() < 0.3 && uni.cols && typeof uni.cols === "object") uni.cols.mcap = R() < 0.5 ? pick() : Array.from({ length: 60 }, pick);
      if (R() < 0.3 && Array.isArray(rel.p) && rel.p.length) rel.p[Math.floor(R() * rel.p.length)] = Array.from({ length: 5 }, pick);
    }
    const out = LEAF.buildField({ relations: rel, universe: uni });
    if (out.status !== "ok") { odd++; continue; }
    const q = read(JSON.parse(JSON.stringify(out)));
    assert.ok(q.end && [...q.wide, ...q.tall].every(([x, y]) => Number.isFinite(x) && Number.isFinite(y) && Math.abs(x) < 700 && Math.abs(y) < 700) && out.r.every((r) => r >= 0 && r <= 300) && out.s.every((s) => s >= -1 && s < 11), "a hostile payload still gives finite positions");
  }
  checks++;
  ok(Object.getOwnPropertyNames(Object.prototype).length === keep, "HOSTILE PAYLOADS: 400 of them, " + odd + " unusable, none threw, and no prototype was touched");
  const huge = { status: "ok", t: Array.from({ length: 4000 }, (_, i) => "T" + i), sectors: ["Energy"], sec: new Array(4000).fill(0), cols: {}, units: {} };
  ok(LEAF.buildField({ universe: huge }).n === LEAF.FIELD.NAMES, "and the count of names is bounded at " + LEAF.FIELD.NAMES);
}

{
  const spend = (fn, runs) => { const a = cpuNow(); for (let k = 0; k < runs; k++) fn(); return (cpuNow() - a) / runs; }, mid = (v) => v.slice().sort((a, b) => a - b)[v.length >> 1], build = () => LEAF.buildField(input(WORLDS[0])), mine = [], theirs = [];
  build();
  referenceKernel();
  for (let k = 0; k < 7; k++) { theirs.push(spend(referenceKernel, 12)); mine.push(spend(build, 1)); }
  const ratio = mid(mine) / mid(theirs);
  ok(Math.min(...mine) < 300, "CPU: 850 names are placed in " + Math.min(...mine).toFixed(0) + " ms of thread CPU, under 300");
  ok(ratio < 40, "and in under 40 times the reference workload: " + ratio.toFixed(1));
  console.log("  CPU " + mid(mine).toFixed(0) + " ms for 850 names, " + ratio.toFixed(1) + " times the reference workload of " + mid(theirs).toFixed(1) + " ms");
}

{
  const FILE = "shared/flows-field-layout.js", small = [fieldWorld({ seed: 31, n: 420 })];
  eq(inspect(LEAF, small).faults, [], "the 420-name world the planted builds are judged on passes with the right leaf");
  const wrong = [
    ["no partner pulls", [["pull[k] = limits.PULL * r * r * Math.sqrt(r) * lightOf(", "pull[k] = 0 * lightOf("]], /near|order/],
    ["opposites left to meet", [["f = limits.APART * oh[k] / 100 * (1 - d / far) / d", "f = 0"]], /stand apart/],
    ["a night that draws the map afresh", [["night = prior ? lastNight(prior, graph) : null;", "night = null;"]], /fiftieth of the width|published as measured/],
    ["a name let off its leash", [["  if (d2 <= leash * leash) return;", "  if (d2 <= leash * leash * 9) return;"]], /fiftieth of the width/],
    ["a drift that leaves the furthest out", [["far: at(0.99)", "far: at(0.5)"]], /published as measured/],
    ["the fifty largest counted among all", [["top: topAll ? topHits / topAll : null", "top: all ? hits / all : null"]], /fifty largest is the measured/],
    ["a baseline that flatters the map", [["sum += Math.min(1, k / (size.get(sec[i]) - 1));", "sum += k / graph.n;"]], /sectors alone would reach/],
    ["the rest length rises with the correlation", [["rest[k] = limits.REST * Math.sqrt(2 * (1 - r));", "rest[k] = limits.REST * 9 * Math.sqrt(2 * r);"]], /near|order/],
    ["the ring runs anticlockwise", [["[-0.632873, -0.774256], [0.632873, -0.774256],", "[0.632873, -0.774256], [-0.632873, -0.774256],"]], /arc|clockwise|home/],
    ["two sectors swapped", [["\"Technology\", \"Communication Services\"", "\"Communication Services\", \"Technology\""]], /ring's order/],
    ["the lights are never parted", [["settle(own, n, limits);", ""], ["steps: limits.OWN, from: limits.WARM, to: limits.COLD, part: limits.PART,", "steps: limits.OWN, from: limits.WARM, to: limits.COLD, part: 0,"], ["tenths[i] = Math.floor(tenths[i] * k);", ""], ["tenths[j] = Math.floor(tenths[j] * k);", ""]], /overlap/],
    ["seeds from the row, not the ticker", [["splitmix32(fnv1a32(t[i]))", "splitmix32((i * 2654435761) >>> 0)"], ["const t = [...info.keys()].sort(cmp)", "const t = [...info.keys()]"]], /order|bytes|stored in/],
    ["a seed that changes with the clock", [["splitmix32(fnv1a32(t[i]))", "splitmix32((fnv1a32(t[i]) ^ (performance.now() * 1000)) >>> 0)"]], /same bytes|stored in/],
    ["area by the cube of value", [["limits.R_MAX * Math.sqrt(cap[i] / max)", "limits.R_MAX * (cap[i] / max)"]], /one scale/],
    ["the truth counted by chance", [["near: all ? hits / all : null", "near: all ? Math.min(1, hits / all + 0.1) : null"]], /published truth/],
    ["the distance ranked against the correlation itself", [["wanted[e] = Math.sqrt(2 * (1 - er[e]));", "wanted[e] = er[e];"]], /published truth/],
    ["groups named by the first two members", [["g.m.slice().sort((a, b) => cap[b] - cap[a] || a - b)", "g.m.slice()"]], /two largest/],
    ["lone names left in the middle", [["r = deg[i] ? Math.sqrt(0.2 + 0.65 * v) : edge[i];", "r = 0.3;"], ["0.3 * (edge[i] - q) / q", "0"]], /edge/],
    ["lone names on a ruled line", [["limits.EDGE_DEPTH * v", "limits.EDGE_DEPTH * 0"]], /ruled line/],
    ["a pair packed under the wrong name", [["kept.map(([j, r]) => j * 101 + r)", "kept.map(([j, r]) => (j ? j - 1 : j) * 101 + r)"]], /packed pairs/],
  ];
  for (const [name, change, expect] of wrong) {
    const bad = await loadMutated(FILE, change), out = inspect(bad, small).faults;
    ok(out.length > 0 && out.some((f) => expect.test(f)), "PLANTED: " + name + " is caught: " + (out[0] || "nothing"));
  }
  console.log("  " + wrong.length + " planted wrong builds of the leaf, each caught");
}

{
  const text = fs.readFileSync(path.join(ROOT, "shared/flows-field-layout.js"), "utf8");
  ok(!/Math\.(random|sin|cos|tan|atan2|exp|log|pow|hypot|cbrt)|\bDate\b|performance|Intl/.test(text), "SAME BYTES ANYWHERE: the leaf uses no random source, no clock and no function whose last digit an engine may choose");
}

console.log("\u2713 flows-field-layout: " + checks + " assertions passed");
