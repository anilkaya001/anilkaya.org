import assert from "node:assert/strict";
import fs from "node:fs";
import { buildField, readField } from "../shared/flows-field-layout.js";
import { DAY, NIGHT, fieldWorld, rng } from "./lib/field-world.mjs";
import { bootModules } from "./lib/ui-boot.mjs";
import { applyTransforms } from "./truth/mutants.mjs";

const FILE = "flows-field-model.js", MINUS = "\u2212";
const KERNEL = bootModules(["flows-ui.js"]).window.FlowsUI, SOURCE = fs.readFileSync(new URL("../assets/js/" + FILE, import.meta.url), "utf8");
const boot = (patches = []) => { const window = { FlowsUI: KERNEL }; new Function("window", applyTransforms(SOURCE, patches, FILE))(window); return window.FlowsUI; };
const WORLD = fieldWorld({ n: 420, seed: 5 }), PAYLOAD = buildField({ relations: WORLD.relations, universe: WORLD.universe }), LEAF = readField(PAYLOAD);
const NIGHTLY = fieldWorld({ n: 120, seed: 6, live: false });
const { universe: U, strips: ST, series: SE, alerts: AL } = WORLD, UNI = new Map(U.t.map((t, i) => [t, i]));
const cell = (key, t) => { const j = UNI.get(t), v = j === undefined ? null : U.cols[key][j]; return v === null || v === undefined ? NaN : v / U.units[key][1]; };
const near = (a, b, e = 1e-9) => (Number.isNaN(a) && Number.isNaN(b)) || (a === b) || Math.abs(a - b) <= e * Math.max(1, Math.abs(a), Math.abs(b));
const fx = (row, k) => { const v = row[ST.fields.indexOf(k)]; return v === null || v === undefined ? NaN : v; };
const zero = Date.parse(DAY + "T00:00:00Z"), minuteOf = (iso) => (Date.parse(iso) + 3 * 3600e3 - zero) / 60e3;

const RANGE = { move: [-3, 3], flow: [-0.5, 0.5], vol: [0, 100], premium: [-60, 60], dealers: [-0.1, 0.1], reports: [63, 0] }, LINE = { move: 1, flow: 0.1, vol: 50, premium: 20, dealers: 0.03, reports: 21 };

function flags(payload) {
  const kept = new Map();
  for (const r of payload.rows) {
    const p = r.prem, a = r.askPrem || 0, b = r.bidPrem || 0, k = a + b > p ? p / (a + b) : 1, key = r.oc + "|" + r.spanStart;
    if (!(p > 0) || (kept.has(key) && kept.get(key).p >= p)) continue;
    kept.set(key, { t: r.t, p, up: (r.cp === "C" ? a : b) * k, dn: (r.cp === "C" ? b : a) * k, m: minuteOf(r.spanStart) });
  }
  return [...kept.values()].sort((x, y) => x.m - y.m);
}

function inspect(UI) {
  const M = UI.fieldModel, faults = [];
  let count = 0;
  const say = (c, m) => { count++; if (!c) faults.push(m); };
  const attempt = (name, fn) => { try { fn(); } catch (error) { faults.push(name + " threw " + (error && error.message)); } };
  const f = M.decode(PAYLOAD), R = rng(4);
  if (!f) return { faults: ["the payload does not decode"], count };

  attempt("decode", () => {
    say(["wide", "tall"].every((s) => LEAF[s].x.every((x, i) => f[s].x[i] === x && f[s].y[i] === LEAF[s].y[i])), "decode: the leaf's positions");
    say(JSON.stringify(f.pairs) === JSON.stringify(LEAF.pairs), "decode: the leaf's pairs");
    const own = f.t.map(() => []);
    for (const [a, b, r] of LEAF.pairs) { own[a].push([b, r]); own[b].push([a, r]); }
    say(f.partners.every((l, i) => { const want = own[i].sort((x, y) => y[1] - x[1] || x[0] - y[0]).slice(0, 5); return JSON.stringify(l) === JSON.stringify(want); }), "decode: five partners at most, the closest first");
    const foes = f.t.map(() => []);
    for (const [a, b, r] of LEAF.apart) { foes[a].push([b, r]); foes[b].push([a, r]); }
    say(LEAF.apart.length > 20 && f.apart === LEAF.apart.length && f.against.every((l, i) => JSON.stringify(l) === JSON.stringify(foes[i].sort((x, y) => y[1] - x[1] || x[0] - y[0]).slice(0, 3))) && f.against.every((l, i) => l.every(([j]) => !f.partners[i].some(([k]) => k === j))), "decode: three names that move against it at most, none of them a partner");
    say(f.groups.every((g, k) => g.m.length === PAYLOAD.g.filter((q) => q === k).length && g.m.length === g.n), "decode: a group holds its members");
    say([null, {}, { ...PAYLOAD, v: 1 }, { ...PAYLOAD, apart: PAYLOAD.apart + "A" }, { ...PAYLOAD, status: "pending" }, { ...PAYLOAD, wide: PAYLOAD.wide.slice(4) }, { ...PAYLOAD, s: PAYLOAD.s.slice(1) }, { ...PAYLOAD, pairs: PAYLOAD.pairs + "A" }, { ...PAYLOAD, shapes: { wide: [0, 1], tall: [1, 1] } }].every((p) => M.decode(p) === null), "decode: a payload that is not whole is null");
  });

  attempt("lenses", () => {
    say(M.LENSES.map((l) => l.id + " " + l.label).join("|") === "move Move|flow Flow|vol Volatility|premium Vol premium|dealers Dealers|reports Reports", "lenses: six, in the order of the spec");
    for (const l of M.LENSES) {
      const [lo, hi] = RANGE[l.id], signed = l.id !== "vol" && l.id !== "reports";
      say(l.lo === lo && l.hi === hi && M.signedKind(l) === signed, "lenses: " + l.id + " runs from " + lo + " to " + hi);
      for (let k = 0; k <= 8; k++) { const v = lo + (hi - lo) * (k / 8 * 1.5 - 0.25), want = signed ? Math.max(-1, Math.min(1, v / hi)) : Math.max(0, Math.min(1, (v - lo) / (hi - lo))); say(near(M.strengthOf(l, v), want, 1e-12), "lenses: " + l.id + " at " + v.toFixed(3) + " is " + want.toFixed(3)); }
      say(Number.isNaN(M.strengthOf(l, NaN)) && Number.isNaN(M.strengthOf(l, null)) && M.heatOf(l, NaN, 21) === 0 && M.heatOf(l, null, 21) === 0, "lenses: an absent " + l.id + " has no strength and no light");
      const line = LINE[l.id], way = hi > lo ? 1 : -1, grid = Array.from({ length: 41 }, (_, k) => (signed ? hi * k / 40 : lo + (hi - lo) * k / 40)), heat = grid.map((v) => M.heatOf(l, v, 21));
      say((l.id === "reports" ? l.line === null && M.heatOf(l, 3) === 0 && M.heatOf(l, 18, 15) === 0 && M.heatOf(l, 14, 15) > 0 : l.line === line) && grid.every((v, k) => (heat[k] > 0) === ((v - line) * way >= 0)) && Math.abs(heat[40] - 1) < 1e-12 && heat.every((g, k) => k === 0 || g >= heat[k - 1]) && (!signed || M.heatOf(l, -line * 1.4) === M.heatOf(l, line * 1.4)), "lenses: " + l.id + " is lit from " + line + " on, and brighter the further past it");
    }
    const at = (id, v) => M.lensOf(id).say(v);
    say([at("move", -1.25), at("move", 2), at("flow", 0.074), at("flow", -0.31), at("vol", 63), at("premium", 11.6), at("premium", -4), at("dealers", 0.0125), at("reports", 7)].join(" ") === MINUS + "1.3 +2.0 +7% " + MINUS + "31% 63 +12 " + MINUS + "4 +1.3% 7", "lenses: figures are printed with their sign: " + [at("move", -1.25), at("flow", 0.074), at("dealers", 0.0125)].join(" "));
    say(M.LENSES.map((l) => l.end(l.lo) + ".." + l.end(l.hi)).join(" ") === [MINUS + "3..+3", MINUS + "50%..+50%", "0..100", MINUS + "60..+60", MINUS + "10%..+10%", "63..0"].join(" "), "lenses: the legend's ends are the lens's ends: " + M.LENSES.map((l) => l.end(l.lo) + ".." + l.end(l.hi)).join(" "));
    say(M.lensOf("nothing").id === "move", "lenses: an unknown one is Move");
  });

  const cols = M.columns(f, U), live = M.liveRows(f, ST), m = M.measures(cols, live);
  attempt("measures", () => {
    const wrong = {};
    let onN = 0;
    f.t.forEach((t, i) => {
      const row = ST.rows[t], on = Boolean(row), chg = on ? fx(row, "chg") : cell("chg", t), sig = cell("sig", t), prem = on ? fx(row, "cp") + fx(row, "pp") : NaN, ed = cell("ed", t);
      if (on) onN++;
      const days = (c) => (sig > 0 ? Math.log(1 + c) / sig : NaN), want = {
        vol: cell("ivp", t), premium: cell("vrp", t) * 100, dealers: cell("gexAdv", t), reports: ed - 1 >= 0 ? ed - 1 : NaN, prem, cap: cell("mcap", t),
      }, now = on ? { px: fx(row, "px"), chg, move: days(chg), flow: Math.max(-1, Math.min(1, fx(row, "net") / prem)) } : { px: NaN, chg: NaN, move: NaN, flow: NaN }, past = { px: cell("px", t), chg: cell("chg", t), move: days(cell("chg", t)), flow: cell("tilt", t) };
      for (const [k, v] of Object.entries(want)) if (!near(m[k][i], v, 1e-9)) wrong[k] = (wrong[k] || 0) + 1;
      for (const k of ["px", "chg", "move", "flow"]) { if (!near(m.now[k][i], now[k])) wrong["now " + k] = (wrong["now " + k] || 0) + 1; if (!near(m.past[k][i], past[k])) wrong["past " + k] = (wrong["past " + k] || 0) + 1; }
      if (m.on[i] !== (on ? 1 : 0)) wrong.on = (wrong.on || 0) + 1;
    });
    say(Object.keys(wrong).length === 0, "measures: every figure of every name from its own cells: " + JSON.stringify(wrong));
    say(m.liveN === onN && onN === WORLD.roster.length && m.fresh === true && m.same === false && m.day === DAY && m.night === NIGHT, "measures: the roster is live and the rest hold " + m.night);
    const same = M.measures(cols, M.liveRows(f, { ...ST, session: NIGHT })), old = M.measures(cols, M.liveRows(f, { ...ST, session: "2026-12-17" })), none = M.measures(cols, M.liveRows(f, null));
    say(same.fresh === false && same.same === true && same.liveN > 0 && same.day === NIGHT, "measures: live rows of the nightly's own session are of the same day, not newer");
    say(old.liveN === 0 && old.day === NIGHT && old.on.every((x) => x === 0) && old.now.px.every(Number.isNaN) && JSON.stringify(old.hub) === "{}", "measures: live rows older than the nightly are not used");
    say(none.liveN === 0 && none.day === NIGHT && f.t.every((t, i) => near(none.reports[i], cell("ed", t))), "measures: with no live rows the nightly stands");
    const far = M.measures(cols, M.liveRows(f, { ...ST, session: "2026-12-29" }));
    say(f.t.every((_, i) => Number.isNaN(far.reports[i])), "measures: a session the calendar does not reach gives no count of sessions");
    const bare = M.columns(f, null);
    say(bare.px.every(Number.isNaN) && bare.day === null, "measures: with no universe every cell is absent, not zero");
    const torn = structuredClone(ST), k0 = ST.fields.indexOf("chg"), who = WORLD.roster[3];
    torn.rows[who][k0] = null;
    const back = M.liveRows(f, torn), i0 = f.at.get(who);
    say(near(back.chg[i0], fx(ST.rows[who], "px") / fx(ST.rows[who], "prev") - 1), "measures: an unstated change is price over the previous close");
  });

  attempt("ranks", () => {
    for (const id of Object.keys(RANGE)) {
      const v = id === "move" || id === "flow" ? m.now[id] : m[id], rank = M.ranked(v), have = v.filter((x) => !Number.isNaN(x));
      say(Array.from({ length: 30 }, () => Math.floor(R() * f.n)).every((i) => (Number.isNaN(v[i]) ? rank(v[i]) === null : near(rank(v[i]), have.filter((x) => x < v[i]).length / have.length))), "ranks: " + id + " is the share of names strictly below");
      const s = have.slice().sort((a, b) => a - b), mid = s.length % 2 ? s[s.length >> 1] : (s[s.length / 2 - 1] + s[s.length / 2]) / 2;
      say(near(M.middle(v), mid), "ranks: " + id + "'s middle is the median");
    }
    say(M.middle([NaN, null]) === null && M.ranked([])(1) === null, "ranks: nothing in, nothing out");
  });

  const W = M.windowsOf(f, AL), mine = flags(AL);
  attempt("windows", () => {
    say(W.day === DAY && W.rows.length === mine.length && W.rows.every((r, k) => near(r.m, mine[k].m) && near(r.p, mine[k].p) && near(r.up, mine[k].up) && near(r.dn, mine[k].dn)), "windows: each flagged window at its own minute with its own sides");
    say(W.rows.every((r) => (f.at.has(r.t) ? r.i === f.at.get(r.t) && !r.hub : r.i === -1 && r.hub === ["SPX", "SPXW", "SPY", "QQQ", "IWM"].includes(r.t))), "windows: a window sits on its name, an index's at the market");
    say(JSON.stringify(W.off) === JSON.stringify([...new Set(mine.map((r) => r.t).filter((t) => !f.at.has(t) && !["SPX", "SPXW", "SPY", "QQQ", "IWM"].includes(t)))].sort()) && W.off.length > 0, "windows: the names that are not on the field are listed: " + W.off);
    say(near(W.floor, Math.min(...mine.map((r) => r.p))) && W.seen === AL.seen, "windows: the smallest premium kept and the count seen");
    const [a, b] = AL.rows, bad = [{ ...a, prem: 0 }, { ...a, prem: null }, { ...a, spanStart: "soon" }, { ...a, cp: "X" }, { ...a, t: 5 }, null], twice = M.windowsOf(f, { ...AL, rows: [a, { ...a, prem: a.prem * 2 }, b, ...bad] });
    say(twice.rows.length === 2 && twice.rows.some((r) => near(r.p, a.prem * 2)) && twice.dropped === bad.length, "windows: one window twice is one, the larger, and " + bad.length + " that cannot be read are counted: " + twice.rows.length + " " + twice.dropped);
    say(M.windowsOf(f, null).rows.length === 0 && M.windowsOf(f, { rows: [a] }).rows.length === 0, "windows: none without a session");
    const over = M.windowsOf(f, { ...AL, rows: [{ ...a, cp: "P", prem: 100, askPrem: 150, bidPrem: 50 }] }).rows[0];
    say(near(over.up, 25) && near(over.dn, 75), "windows: sides past the premium are scaled to it, and a put bought is bearish: " + over.up + " " + over.dn);
    const many = Array.from({ length: 230 }, (_, k) => ({ ...a, oc: "C" + k, prem: 1e6 + ((k * 7919) % 230) * 1000, askPrem: 0, bidPrem: 0, spanStart: DAY + "T" + String(15 + (k % 5)).padStart(2, "0") + ":" + String((k * 13) % 60).padStart(2, "0") + ":00Z" })), held = M.windowsOf(f, { ...AL, cap: 180, rows: many }), cut = many.map((r) => r.prem).sort((x, y) => y - x)[179];
    say(held.rows.length === 180 && held.floor === cut && held.full === true && held.rows.every((r, k) => r.p >= cut && (k === 0 || r.m >= held.rows[k - 1].m)), "windows: the largest are held when there are more than the record's own number, still in order of time: " + held.rows.length + " " + held.floor);
    say(M.windowsOf(f, { ...AL, cap: undefined, rows: many }).rows.length === 180 && M.windowsOf(f, { ...AL, shed: 0, cap: 180, rows: many.slice(0, 40) }).full === false && M.windowsOf(f, { ...AL, shed: 9, cap: 180, rows: many.slice(0, 40) }).full === true, "windows: and a record says whether it is whole");
    const lean = [[65, 35, 100, 1], [64.9, 35.1, 100, 0], [35, 65, 100, -1], [50, 0, 100, 1], [49, 0, 100, 0], [0, 0, 100, 0], [30, 30, 60, 0]];
    say(lean.every(([up, dn, p, want]) => M.leanOf({ up, dn, p }) === want), "windows: a lean needs half the premium sided and 65% of it on one side");
  });

  attempt("sent windows", () => {
    const [a, b, c] = AL.rows, next = { ...c, spanStart: "2026-12-22T15:10:00Z" }, stale = { ...b, spanStart: NIGHT + "T15:10:00Z" }, lead = { ...AL, rows: [a, b] }, all = M.withSent(lead, [c, stale, { t: "SYA101" }, null], NIGHT);
    say(all.sessionDate === AL.sessionDate && all.cap === AL.cap && all.readAt === AL.readAt && JSON.stringify(all.rows) === JSON.stringify([a, b, c]) && lead.rows.length === 2, "sent windows: those of the stored session join it, the record itself untouched: " + all.rows.length);
    const over = M.withSent(lead, [c, next], NIGHT);
    say(over.sessionDate === "2026-12-22" && JSON.stringify(over.rows) === JSON.stringify([next]), "sent windows: the first of a new session begins it, alone");
    say(M.withSent(lead, [], NIGHT) === lead && M.withSent(null, [], NIGHT) === null && M.withSent(null, [c], NIGHT).sessionDate === DAY, "sent windows: none leaves the record as it is, and they stand without one");
    say(M.withSent(lead, [stale], NIGHT).rows.length === 2 && M.withSent(null, [stale], DAY) === null, "sent windows: one of an earlier session is not today's");
  });

  const S = M.sessionOf(DAY, W, SE, AL.readAt);
  attempt("session", () => {
    say(S.open === 1050 && S.close === 1440, "session: 17:30 to 24:00 in Türkiye time in December: " + S.open + " " + S.close);
    say(S.end === 1396 && S.reads.length === 24 && S.reads.every((r, k) => r.m === Math.floor(minuteOf(SE.t[k])) && r.k === k), "session: the bar ends at the last read: " + S.end);
    const summer = M.sessionOf("2026-07-15", null, null, null);
    say(summer.open === 990 && summer.close === 1380 && summer.end === 990, "session: 16:30 to 23:00 in July, with nothing read yet");
    const half = M.sessionOf(DAY, { ...W, rows: W.rows.filter((r) => r.m < 1255) }, { ...SE, t: SE.t.slice(0, 12) }, DAY + "T18:00:00Z", 210);
    say(half.open === 1050 && half.close === 1260 && half.end === 1260 && half.bins.length === 42, "session: a half day ends at 21:00 and its strip with it: " + [half.open, half.close, half.end, half.bins.length]);
    let sums = 0, ties = 0;
    for (let q = 1040; q <= 1440; q += 6.5) {
      const own = mine.filter((r) => r.m <= q), t = M.tally(S, q), all = own.reduce((a, r) => a + r.p, 0), up = own.reduce((a, r) => a + r.up, 0), dn = own.reduce((a, r) => a + r.dn, 0);
      if (t.n !== own.length || !near(t.all, all) || !near(t.up, up) || !near(t.dn, dn) || !(up + dn > 0 ? near(t.lean, up / (up + dn)) : t.lean === null)) sums++;
    }
    for (const r of mine.slice(0, 40)) if (M.upTo(S, r.m) !== mine.filter((x) => x.m <= r.m).length) ties++;
    say(sums === 0 && ties === 0, "session: the counter is the sum of the windows so far: " + sums + " " + ties);
    const bins = Array.from({ length: 78 }, (_, k) => mine.filter((r) => Math.min(77, Math.floor((r.m - 1050) / 5)) === k));
    say(S.bins.length === 78 && S.bins.every((b, k) => b.n === bins[k].length && near(b.up, bins[k].reduce((a, r) => a + r.up, 0)) && near(b.dn, bins[k].reduce((a, r) => a + r.dn, 0)) && near(b.up + b.dn + b.no, bins[k].reduce((a, r) => a + r.p, 0))), "session: each bar of the time strip is its five minutes");
    say(M.sessionOf("not a day", W, SE, null) === null && M.sessionOf(DAY, W, { ...SE, session: NIGHT }, AL.readAt).reads.length === 0, "session: a series of another day is not replayed");
  });

  attempt("replay", () => {
    let bad = 0, hubs = 0;
    for (const q of [1050, 1058, 1061, 1075.6, 1100, 1237.25, 1396]) {
      const k = SE.t.reduce((a, t, j) => (Math.floor(minuteOf(t)) <= q ? j : a), -1), r = M.replayAt(f, m, S, q);
      if (r.k !== k || r.at !== (k >= 0 ? Math.floor(minuteOf(SE.t[k])) : null)) bad++;
      f.t.forEach((t, i) => {
        const on = WORLD.roster.includes(t), px = on && k >= 0 ? SE.base[t] + SE.cols.px[t][k] * 0.01 : NaN, sig = cell("sig", t), prem = on ? fx(ST.rows[t], "cp") + fx(ST.rows[t], "pp") : NaN, last = on ? fx(ST.rows[t], "px") / (1 + fx(ST.rows[t], "chg")) : NaN;
        if (!near(r.px[i], px) || !near(r.chg[i], px / last - 1, 1e-8) || !near(r.move[i], sig > 0 ? Math.log(px / last) / sig : NaN, 1e-8) || !near(r.flow[i], k >= 0 && on ? Math.max(-1, Math.min(1, SE.cols.net[t][k] * 1000 / prem)) : NaN, 1e-8)) bad++;
      });
      if (k >= 0 && !["SPY", "QQQ", "IWM"].every((t) => near(r.hub[t].chg, (SE.base[t] + SE.cols.px[t][k] * 0.01) / (fx(ST.rows[t], "px") / (1 + fx(ST.rows[t], "chg"))) - 1, 1e-8))) hubs++;
    }
    say(bad === 0, "replay: at seven minutes each live name is its own stored read over the last close: " + bad);
    say(hubs === 0, "replay: the index funds at the centre too: " + hubs);
    let flares = 0, embers = 0;
    for (const q of [1062, 1190.5, 1390]) {
      const got = M.flaresAt(S, q), want = mine.filter((r) => q - r.m >= 0 && q - r.m < M.FLARE_MIN);
      if (got.length !== want.length || !got.every((g) => near(g.age, (q - g.r.m) / 10)) || !near(got.reduce((a, g) => a + g.r.p, 0), want.reduce((a, r) => a + r.p, 0))) flares++;
      const by = new Map(), smooth = (a) => { const x = Math.max(0, Math.min(1, (a - 10) / 15)); return 1 - x * x * (3 - 2 * x); };
      for (const r of mine) { if (r.m > q || q - r.m >= 25) continue; const i = f.at.has(r.t) ? f.at.get(r.t) : ["SPX", "SPXW", "SPY", "QQQ", "IWM"].includes(r.t) ? f.n : -1; if (i < 0) continue; const e = by.get(i) || { p: 0, up: 0, dn: 0, heat: 0 }; e.p += r.p; e.up += r.up; e.dn += r.dn; e.heat = Math.max(e.heat, smooth(q - r.m)); by.set(i, e); }
      const lit = M.embersAt(f, S, q);
      if (lit.length !== by.size || !lit.every((e) => { const w = by.get(e.i), side = w.up + w.dn, want2 = side < w.p / 2 || !(side > 0) ? 0 : w.up / side >= 0.65 ? 1 : w.dn / side >= 0.65 ? -1 : 0; return near(e.p, w.p) && e.lean === want2 && near(e.heat, w.heat); })) embers++;
    }
    say(flares === 0, "replay: a flare is a window of the last ten minutes, aged by the minute");
    say(embers === 0, "replay: an ember is a name's windows of the last quarter of an hour past their flare, with the lean of the whole, and then it is out");
  });

  attempt("sizes", () => {
    const rad = M.flowRadii(m.prem, 2.4), top = Math.max(...m.prem.filter((v) => !Number.isNaN(v)));
    say(rad.every((r, i) => near(r, m.prem[i] > 0 ? Math.max(2.4, 24 * Math.sqrt(m.prem[i] / top)) : 2.4)), "sizes: in Flow a radius is the root of the premium on one scale");
    for (const shape of ["wide", "tall"]) {
      const at = M.nudge(f[shape], rad, 2.4);
      let touch = 0, far = 0;
      for (let i = 0; i < f.n; i++) {
        far = Math.max(far, Math.hypot(at.x[i] - f[shape].x[i], at.y[i] - f[shape].y[i]));
        for (let j = i + 1; j < f.n; j++) if ((rad[i] > 2.4 || rad[j] > 2.4) && Math.hypot(at.x[i] - at.x[j], at.y[i] - at.y[j]) < rad[i] + rad[j]) touch++;
      }
      say(touch === 0 && far < 40, "sizes: " + shape + ": no two lights sized by premium overlap, and none moves far: " + touch + " " + far.toFixed(1));
    }
    const free = { x: [0, 100], y: [0, 0], A: 632, B: 395 }, still = M.nudge(free, [5, 5], 2.4);
    say(still.x[0] === 0 && still.x[1] === 100, "sizes: lights that do not touch are not moved");
    for (const i of [0, 7, 200]) say(JSON.stringify(M.nearestTo(f.wide, i, 12)) === JSON.stringify(f.t.map((_, j) => j).filter((j) => j !== i).sort((p, q) => Math.hypot(f.wide.x[p] - f.wide.x[i], f.wide.y[p] - f.wide.y[i]) - Math.hypot(f.wide.x[q] - f.wide.x[i], f.wide.y[q] - f.wide.y[i]) || p - q).slice(0, 12)), "sizes: the twelve nearest lights of " + f.t[i]);
  });

  attempt("camera", () => {
    const spot = f.wide, fit = M.fitView(spot, 1440, 900, { l: 20, r: 20, t: 60, b: 100 }), v = M.viewOf(fit, { x: 40, y: -30, z: 3.2 });
    say(near(fit.s0, Math.min(1400 / (2 * spot.A), 740 / (2 * spot.B))) && fit.ox === 720 && fit.oy === 430, "camera: the whole plane fits between its insets");
    say(near(v.planeX(v.toX(123)), 123) && near(v.planeY(v.toY(-77)), -77) && near(v.toX(40), 720) && near(v.s, fit.s0 * 3.2) && near(v.k, fit.s0 * Math.sqrt(3.2)), "camera: a point goes to the screen and back");
    let ends = 0, dips = 0, jumps = 0;
    for (let k = 0; k < 60; k++) {
      const a = { x: (R() - 0.5) * 900, y: (R() - 0.5) * 500, z: Math.exp(R() * 3) }, b = k % 5 ? { x: (R() - 0.5) * 900, y: (R() - 0.5) * 500, z: Math.exp(R() * 3) } : { ...a, z: a.z * 2 }, path = M.flight(a, b, 1300), s = path.at(0), e = path.at(1), nearly = path.at(0.9999);
      if (!near(s.x, a.x, 1e-6) || !near(s.y, a.y, 1e-6) || !near(s.z, a.z, 1e-6) || !near(e.x, b.x) || !near(e.z, b.z) || Math.hypot(nearly.x - b.x, nearly.y - b.y) > 2) ends++;
      let was = s, longest = 0;
      for (let q = 1; q <= 100; q++) { const p = path.at(q / 100), move = Math.hypot(p.x - was.x, p.y - was.y) * Math.min(p.z, was.z) / 1300; longest = Math.max(longest, move); if (!(p.z > 0) || !Number.isFinite(p.x)) jumps++; was = p; }
      if (longest > 0.12) jumps++;
      const d = Math.hypot(a.x - b.x, a.y - b.y);
      if (d > 500 && a.z > 6 && b.z > 6 && !(path.at(0.5).z < Math.min(a.z, b.z))) dips++;
    }
    say(ends === 0 && dips === 0 && jumps === 0, "camera: a flight starts here, ends there, never leaps, and pulls back on the way when it is far: " + [ends, dips, jumps]);
    const h = M.held({ x: 9e9, y: -9e9, z: 900 }, spot), g = M.held({ x: 9e9, y: 0, z: 0.01 }, spot);
    say(h.z === M.ZOOM_MAX && h.x <= spot.A * 1.03 && h.y >= -spot.B * 1.03 && g.z === M.ZOOM_MIN && g.x <= spot.A * 0.13, "camera: it cannot be lost off the plane");
  });

  attempt("picking", () => {
    const fit = M.fitView(f.wide, 1440, 900, { l: 20, r: 20, t: 60, b: 100 }), v = M.viewOf(fit, { x: 0, y: 0, z: 1 });
    let wrong = 0, own = 0;
    for (let k = 0; k < 200; k++) {
      const x = R() * 1440, y = R() * 900, order = f.t.map((_, i) => [Math.hypot(v.toX(f.wide.x[i]) - x, v.toY(f.wide.y[i]) - y) - Math.max(1.35, f.r[i] * v.k), i]).sort((a, b) => a[0] - b[0])[0], got = M.pick(v, f.wide, f.r, 1.35, x, y, 9);
      if (got !== (order[0] < 9 ? order[1] : -1)) wrong++;
    }
    for (let i = 0; i < f.n; i++) if (M.pick(v, f.wide, f.r, 1.35, v.toX(f.wide.x[i]), v.toY(f.wide.y[i]), 9) !== i) own++;
    say(wrong === 0 && own === 0, "picking: the light whose edge is nearest, within reach, and each light at its own centre: " + wrong + " " + own);
    const cross = { x: [0, 10, -10, 0, 0, 30, 9], y: [0, 0, 0, -10, 10, 2, 30] }, go = (k, ok) => M.neighbour(cross, 0, k, ok);
    say([go("ArrowRight"), go("ArrowLeft"), go("ArrowUp"), go("ArrowDown"), go("Enter")].join() === "1,2,3,4,-1" && go("ArrowRight", (j) => j !== 1) === 5 && M.neighbour(cross, 5, "ArrowRight") === -1, "picking: an arrow goes to the nearest name that way, and stays at the edge");
    let back = 0;
    for (let i = 0; i < f.n; i += 7) for (const [key, dx, dy] of [["ArrowRight", 1, 0], ["ArrowLeft", -1, 0], ["ArrowUp", 0, -1], ["ArrowDown", 0, 1]]) { const j = M.neighbour(f.wide, i, key); if (j >= 0 && (f.wide.x[j] - f.wide.x[i]) * dx + (f.wide.y[j] - f.wide.y[i]) * dy <= 0) back++; }
    say(back === 0, "picking: never the other way");
  });

  attempt("standing out", () => {
    let bad = 0;
    for (const l of M.LENSES) for (const count of [2, 5]) {
      const v = l.id === "move" || l.id === "flow" ? m.past[l.id] : m[l.id], use = (i) => m.on[i] === 1 || i % 3 === 0, signed = l.id !== "vol" && l.id !== "reports", own = f.t.map((_, i) => i).filter((i) => use(i) && !Number.isNaN(v[i])), size = (i, j) => f.r[j] - f.r[i] || i - j;
      const up = own.filter((i) => !signed || v[i] > 0).sort((i, j) => (l.id === "reports" ? v[i] - v[j] : v[j] - v[i]) || size(i, j)).slice(0, count), down = own.filter((i) => v[i] < 0).sort((i, j) => v[i] - v[j] || size(i, j)).slice(0, count);
      if (JSON.stringify(M.standouts(l, v, use, f.r, count)) !== JSON.stringify(signed ? [up, down] : [up])) bad++;
    }
    say(bad === 0, "standing out: the furthest up and down of a signed lens, the highest or the soonest of the others, the larger name first when level: " + bad);
    const none = M.standouts(M.lensOf("move"), [0, NaN, 1], () => true, [1, 1, 1], 5);
    say(JSON.stringify(none) === "[[2],[]]", "standing out: a flat or absent figure stands out in nothing");
    const one = { x: [-100, -90, 0, 10, 300], y: [-40, 0, 5, 20, 60], A: 632, B: 395 }, all = M.frameOf(one, [0, 1, 2, 3, 4], 0, 1, 9), mid = M.frameOf(one, [0, 1, 2, 3, 4], 0.25, 1, 20);
    say(near(all.x, 100) && near(all.y, 10) && near(all.z, Math.min(0.72 * 1264 / 400, 0.72 * 790 / 100)) && near(mid.x, -40) && near(mid.y, 10) && near(mid.z, Math.min(0.72 * 1264 / 100, 0.72 * 790 / 20)), "standing out: a frame centres its names and leaves them air: " + JSON.stringify([all, mid]));
    say(M.frameOf(one, [2], 0, 3, 7).z === 7 && M.frameOf(one, [0, 1, 2, 3, 4], 0, 3, 7).z === 3 && M.frameOf(one, [], 0, 1, 2) === null, "standing out: within the zooms asked for");
    const fit = M.fitView(f.wide, 1440, 900, { l: 20, r: 20, t: 60, b: 100 }), v = M.viewOf(fit, { x: 60, y: -40, z: 2.4 }), box = { x: 100, y: 90, w: 1000, h: 640 }, want = f.t.map((_, i) => i).filter((i) => { const x = fit.ox + (f.wide.x[i] - 60) * fit.s0 * 2.4, y = fit.oy + (f.wide.y[i] + 40) * fit.s0 * 2.4; return x >= 100 && x <= 1100 && y >= 90 && y <= 730; });
    say(want.length > 20 && want.length < f.n && JSON.stringify(M.within(v, f.wide, box)) === JSON.stringify(want), "standing out: the names in view are the ones inside the window: " + want.length);
    const wide2 = f.t.map((_, i) => i).filter((i) => { const x = v.toX(f.wide.x[i]), y = v.toY(f.wide.y[i]), r = f.r[i] * v.k; return x + r >= box.x && x - r <= box.x + box.w && y + r >= box.y && y - r <= box.y + box.h; });
    say(wide2.length > want.length && JSON.stringify(M.within(v, f.wide, box, f.r)) === JSON.stringify(wide2), "standing out: with their sizes given, a light that reaches into the box is in it: " + wide2.length);
    const ink = [[0, 0], [1, 0], [0.5, 60], [0.5, 150], [0.9, 600]].map(([r, d]) => M.linkInk(r, d));
    let torn = 0, two = 0, lost = 0;
    for (let k = 0; k < 400; k++) {
      const end = () => { const a = R() * 2 * Math.PI, d = 40 + 260 * R(); return [Math.cos(a) * d, Math.sin(a) * d]; }, [x0, y0] = end(), [x1, y1] = end(), r = Math.min(66, Math.hypot(x0, y0), Math.hypot(x1, y1)), parts = M.behind(x0, y0, x1, y1, 66), L2 = Math.hypot(x1 - x0, y1 - y0), on = (t) => parts.some(([a, b, c, d]) => { const s = ((a - x0) * (x1 - x0) + (b - y0) * (y1 - y0)) / L2 / L2, e = ((c - x0) * (x1 - x0) + (d - y0) * (y1 - y0)) / L2 / L2; return t >= s && t <= e; });
      if (parts.length === 2) two++;
      if (!parts.length) lost++;
      for (let q = 1; q < 60; q++) { const t = q / 60, d = Math.hypot(x0 + (x1 - x0) * t, y0 + (y1 - y0) * t); if (Math.abs(d - r) > 0.01 && on(t) !== d > r) torn++; }
    }
    say(torn === 0 && lost === 0 && two > 40, "standing out: a line is whole but for its way behind the market's circle, which ends where the nearer name stands: " + [torn, lost, two]);
    const heap = { x: Array.from({ length: 41 }, () => R() * 400 - 200), y: Array.from({ length: 41 }, () => R() * 200 - 100) }, own = Array.from({ length: 13 }, (_, k) => k * 3), nth = (from, k) => own.map((i) => from[i]).sort((a, b) => a - b)[k], core = M.coreOf(heap, own), pair = M.coreOf({ x: [0, 8], y: [4, 0] }, [0, 1]);
    say(near(core.x, nth(heap.x, 6)) && near(core.y, nth(heap.y, 6)) && near(core.x0, nth(heap.x, 3)) && near(core.x1, nth(heap.x, 9)) && near(core.y0, nth(heap.y, 3)) && near(core.y1, nth(heap.y, 9)) && near(pair.x, 4) && near(pair.x0, 2) && near(pair.y1, 3), "standing out: the middle of a group is its median and the box that holds its inner half: " + JSON.stringify([core, pair]));
    say(near(ink[0], 0.1) && near(ink[1], 0.4) && near(ink[3], 0.175 * (0.15 + 0.425)) && ink[2] > ink[3] && ink[4] < 0.34 * 0.21, "standing out: a line is stronger with its correlation and fades with its length: " + ink.map((x) => x.toFixed(3)));
  });

  attempt("labels", () => {
    let over = 0, out = 0, order = 0, kept = 0;
    const cross = (a, b, g = 0) => a.x < b.x + b.w + g && b.x < a.x + a.w + g && a.y < b.y + b.h + g && b.y < a.y + a.h + g;
    for (let q = 0; q < 12; q++) {
      const items = Array.from({ length: 160 }, (_, k) => { const x = R() * 900, y = R() * 560, w = 20 + R() * 90, h = 12 + R() * 22; return { key: "k" + k, w, h, at: [[x, y], [x - w, y], [x, y + h]] }; }), blocked = Array.from({ length: 14 }, (_, k) => ({ x: R() * 800, y: R() * 500, w: 30 + R() * 90, h: 14 + R() * 60, ...(k % 3 ? {} : { of: "k" + k }) })), [ex, ey] = q % 2 ? [14, 8] : [2, 2], got = M.declutter(items, blocked, 900, 560, 3, Infinity, ex, ey);
      kept += got.length;
      got.forEach((a, i) => { if (a.x < ex || a.y < ey || a.x + a.w > 900 - ex || a.y + a.h > 560 - ey) out++; for (const b of got.slice(i + 1)) if (cross(a, b, 2.99)) over++; for (const b of blocked) if (b.of !== a.key && cross(a, b, 2.99)) over++; });
      const place = new Map(items.map((it, k) => [it.key, k]));
      if (got.some((a, i) => i && place.get(got[i - 1].key) > place.get(a.key))) order++;
      const first = items.find((it) => !blocked.some((b) => b.of !== it.key && cross({ x: it.at[0][0], y: it.at[0][1], w: it.w, h: it.h }, b, 3)) && it.at[0][0] > ex && it.at[0][1] > ey && it.at[0][0] + it.w < 900 - ex && it.at[0][1] + it.h < 560 - ey);
      if (first === items[0] && got[0].key !== "k0") order++;
    }
    say(over === 0 && out === 0 && order === 0 && kept > 400, "labels: none meets another, a control or the edge, the first come first: " + [over, out, order, kept]);
    const line = (x, soft = true) => M.declutter([{ key: "a", soft: true, w: 40, h: 14, at: [[100, 100]] }, { key: "b", soft, w: 40, h: 14, at: [[x, 100]] }, { key: "c", soft: true, w: 40, h: 14, at: [[100, 118]] }], [{ x: 40, y: 100, w: 56, h: 14 }], 900, 560).map((o) => o.key).join("");
    say(line(149) === "ac" && line(151.5) === "abc" && line(144) === "ac" && line(144, false) === "abc", "labels: two on one line stand a word's room apart, and one above another, beside a control or beside a sector's name stands as close as before: " + [line(149), line(151.5), line(144), line(144, false)]);
    const top = M.declutter([{ key: "hub", over: true, w: 40, h: 40, at: [[100, 100]] }], [{ x: 90, y: 90, w: 60, h: 60, of: "t1" }, { x: 300, y: 0, w: 9, h: 9 }], 900, 560), none = M.declutter([{ key: "hub", over: true, w: 40, h: 40, at: [[100, 100]] }], [{ x: 90, y: 90, w: 60, h: 60 }], 900, 560);
    const must = (over) => M.declutter([{ key: "s1", must: over, w: 40, h: 20, at: [[100, 100], [110, 100]] }], [{ x: 90, y: 90, w: 90, h: 60, of: "t1" }], 900, 560), gone = M.declutter([{ key: "s1", must: true, w: 40, h: 20, at: [[100, 100]] }], [{ x: 90, y: 90, w: 90, h: 60 }], 900, 560);
    say(must(true).length === 1 && must(false).length === 0 && gone.length === 0, "labels: a sector's name stands over a light when it has nowhere else, never over a control");
    say(top.length === 1 && none.length === 0, "labels: the centre may stand over a light and never over a control");
    const least = M.declutter([{ key: "t9", must: true, w: 40, h: 20, at: [[100, 100], [200, 100], [300, 100]] }], [{ x: 90, y: 90, w: 60, h: 60, of: "t1" }, { x: 234, y: 90, w: 60, h: 60, of: "t2" }, { x: 290, y: 90, w: 60, h: 60, of: "t3" }], 900, 560)[0];
    say(least.x === 200 && least.side === 1, "labels: where every place covers a light, the one that covers least is taken: " + least.x);
    const far = (of) => M.declutter([{ key: "t9", over: true, tax: (q) => (q ? 1e4 : 0), w: 40, h: 20, at: [[100, 100], [200, 100]] }], [{ x: 90, y: 90, w: 60, h: 60, ...of }], 900, 560)[0].side;
    say(far({ of: "t1" }) === 0 && far({}) === 1, "labels: a partner's name keeps to the far side over a light, and comes round only for a label: " + [far({ of: "t1" }), far({})]);
    const row = (n, soft) => Array.from({ length: n }, (_, k) => ({ key: (soft ? "t" : "h") + k, soft, w: 30, h: 12, at: [[10 + (k % 12) * 60, (soft ? 200 : 20) + Math.floor(k / 12) * 30]] })), capped = M.declutter([...row(30, true), ...row(9, false)], [{ x: 0, y: 195, w: 200, h: 20 }], 900, 560, 3, 7);
    say(capped.filter((o) => o.soft).length === 7 && capped.filter((o) => !o.soft).length === 9 && capped[0].key === "t4", "labels: the count of names is of those that found a place, and holds nothing else back: " + capped.length);
    for (const [w, h, spot, small] of [[1090, 660, f.wide, false], [2090, 1180, f.wide, false], [366, 440, f.tall, true]]) {
      const fit = M.fitView(spot, w, h, { l: 14, r: 14, t: 12, b: 12 }), v = M.viewOf(fit, { x: 0, y: 0, z: 1 }), blocked = [{ x: 0, y: h - 36, w: 96, h: 36 }], got = M.sectorSpots(f, spot, v, f.sectors.map(() => ({ w: small ? 74 : 92, h: 17 })), blocked, small), box = got.map((q) => ({ s: q.s, x: v.toX(q.x) - q.w / 2, y: v.toY(q.y) - q.h / 2, w: q.w, h: q.h }));
      const has = f.sectors.map((_, s) => f.sec.some((q) => q === s)).filter(Boolean).length;
      let bad = 0;
      box.forEach((a, i) => { if (a.x < 9.9 || a.y < 9.9 || a.x + a.w > w - 9.9 || a.y + a.h > h - 9.9 || blocked.some((b) => cross(a, b)) || box.slice(i + 1).some((b) => cross(a, b))) bad++; });
      const away = box.filter((a) => { const own = f.t.map((_, i) => i).filter((i) => f.sec[i] === a.s), xs = own.map((i) => v.toX(spot.x[i])).sort((p, q) => p - q), ys = own.map((i) => v.toY(spot.y[i])).sort((p, q) => p - q); return Math.hypot(a.x + a.w / 2 - xs[own.length >> 1], a.y + a.h / 2 - ys[own.length >> 1]) > Math.min(w, h) * (small ? 0.4 : 0.26); }).length;
      say(got.length === has && bad === 0 && away === 0, "labels: at " + w + " by " + h + " each sector's name stands by its own names, clear of the rest: " + [got.length, bad, away]);
      const L = f.t.map((_, i) => [v.toX(spot.x[i]), v.toY(spot.y[i]), f.sec[i]]), kin = box.map((a) => L.map(([x, y, s]) => [Math.hypot(Math.max(0, a.x - x, x - a.x - a.w), Math.max(0, a.y - y, y - a.y - a.h)), s]).sort((p, q) => p[0] - q[0]).slice(0, 8).filter((q) => q[1] === a.s).length);
      const big = box.map((a) => f.sec.filter((s) => s === a.s).length >= 40);
      say(kin.every((c, k) => !big[k] || c >= (small ? 4 : 5)) && kin.reduce((a, b) => a + b, 0) >= kin.length * (small ? 5.5 : 6.2), "labels: at " + w + " by " + h + " the lights around a sector's name are its own: " + kin);
    }
  });

  attempt("light and words", () => {
    const seat = (dear) => M.declutter([{ key: "q", kind: "group", over: true, must: true, w: 40, h: 16, at: [[40, 40], [140, 40]] }], [{ x: 44, y: 40, w: 20, h: 16, of: "a", ...dear }, { x: 140, y: 40, w: 30, h: 16, of: "b" }], 400, 200)[0].side;
    say(seat({}) === 0 && seat({ dear: 4 }) === 1, "labels: a word that must lie over a light takes the dark one before the lit: " + [seat({}), seat({ dear: 4 })]);
  });

  attempt("a morning before its first windows", () => {
    const old = M.windowsOf(f, AL, "2026-12-22"), own = M.windowsOf(f, AL, DAY), later = M.windowsOf(f, AL, "2026-12-18");
    say(old.rows.length === 0 && old.day === DAY && own.rows.length === W.rows.length && later.rows.length === W.rows.length, "a morning before its first windows: yesterday's are not replayed under today's prices: " + [old.rows.length, own.rows.length, later.rows.length]);
  });

  attempt("one ring at the market", () => {
    const row = (p, up, dn, age) => ({ r: { p, up, dn }, age }), own = [row(8e6, 8e6, 0, 0.5), row(4e6, 0, 4e6, 0.25), row(1e6, 0, 0, 0.1)], ring = M.ringOf(own), left = 8e6 * 0.5 + 4e6 * 0.75 + 1e6 * 0.9;
    say(near(ring.p, left) && ring.age === 0.1 && ring.lean === 0 && near(M.ringOf(own.slice().reverse()).p, left) && M.ringOf([]) === null, "one ring at the market: its premium is what is left of every window that flares: " + JSON.stringify(ring));
    say(M.ringOf([row(9e6, 9e6, 0, 0.2), row(1e6, 0, 1e6, 0.2)]).lean === 1 && M.ringOf([row(9e6, 0, 9e6, 0.2), row(1e6, 1e6, 0, 0.2)]).lean === -1, "one ring at the market: and its colour the lean of the sum");
  });

  attempt("two names on one line", () => {
    const at = (x) => [[x, 40]], a = { key: "ta", kind: "name", must: true, w: 40, h: 16, at: at(40) }, b = (x) => ({ key: "tb", kind: "name", w: 40, h: 16, at: [[x, 40], [x, 90]] }), seat = (x) => M.declutter([a, b(x)], [], 400, 200).find((o) => o.key === "tb").side;
    say(seat(84) === 1 && seat(90) === 1 && seat(92) === 0, "two names on one line: they stand eleven pixels apart, or one goes to another line: " + [84, 90, 92].map(seat));
    const beside = (gap, own) => M.declutter([{ key: "ta", kind: "name", w: 40, h: 16, at: [[40, 40], [40, 90]] }], [{ x: 80 + gap, y: 40, w: 16, h: 16, of: "tb", ...own }], 400, 200)[0].side;
    say(beside(5, { lit: true }) === 1 && beside(10, { lit: true }) === 1 && beside(12, { lit: true }) === 0 && beside(5, {}) === 0 && beside(5, { lit: true, of: "ta" }) === 0, "two names on one line: nor does a name stand against another's lit light: " + [beside(5, { lit: true }), beside(12, { lit: true }), beside(5, {}), beside(5, { lit: true, of: "ta" })]);
  });

  attempt("address", () => {
    const full = { lens: "vol", v: "list", z: 3.25, c: [120, -44], s: "SYA101", m: 1201, f: [12.5, 80] }, text = M.writeHash(full);
    say(text === "#lens=vol&v=list&z=3.25&c=120,-44&s=SYA101&m=1201&f=12.5,80", "address: written: " + text);
    say(JSON.stringify(M.readHash(text)) === JSON.stringify({ lens: "vol", z: 3.25, c: [120, -44], s: "SYA101", m: 1201, v: "list", f: [12.5, 80] }), "address: and read back: " + JSON.stringify(M.readHash(text)));
    say(M.writeHash({ lens: "move", v: "map", z: 1, c: [0, 0], s: null, m: null, f: null }) === "", "address: the opening view needs none");
    say(M.writeHash({ lens: "move", z: 1, c: [40, 0] }) === "#z=1&c=40,0", "address: a moved plane is kept at its own zoom");
    const odd = M.readHash("#lens=evil&z=1e9&c=1,2,3&s=%3Cscript%3E&m=NaN&f=80,20&v=grid&since=never");
    say(Object.values(odd).every((v) => v === null), "address: what is not an address is ignored: " + JSON.stringify(odd));
    say(M.readHash("s=sya101").s === "SYA101" && M.readHash("#lens=flow&since=close").lens === "flow", "address: a ticker is read in capitals, and an old address still opens");
    say(["ALL", "A", "IT", "ON", "BRK.B", "MAP", "LIST"].every((t) => M.readHash(M.writeHash({ lens: "move", s: t, z: 1, c: [0, 0] })).s === t), "address: a name that is also a word goes round");
  });

  attempt("search", () => {
    const names = (t) => ({ SYA101: "Sample Lithium 101", SYB103: "Lithium Works" })[t] || "Sample " + t;
    const got = M.find(f, names, "sya10").map((i) => f.t[i]);
    say(got.length === 8 && got.every((t) => t.startsWith("SYA10")), "search: a ticker's start finds it: " + got);
    say(f.t[M.find(f, names, "SYA110")[0]] === "SYA110", "search: the whole ticker comes first");
    const by = M.find(f, names, "lithium").map((i) => f.t[i]).filter((t) => ["SYA101", "SYB103"].includes(t));
    say(by.join() === (f.at.has("SYB103") ? "SYB103,SYA101" : "SYA101"), "search: then a name's start, then a word in it: " + by);
    const four = { n: 4, t: ["AF", "F", "FAST", "FDX"], r: [9, 3, 30, 20] };
    say(M.find(four, null, "f").join() === "1,2,3", "search: a one-letter ticker comes before the larger names it begins: " + M.find(four, null, "f"));
    say(M.find(f, names, "  ").length === 0 && M.find(f, names, "ZZZZ").length === 0 && M.find(f, null, "SYA", 3).length === 3, "search: nothing finds nothing");
  });

  attempt("nightly alone", () => {
    const g = M.decode(buildField({ relations: NIGHTLY.relations, universe: NIGHTLY.universe })), q = M.measures(M.columns(g, NIGHTLY.universe), M.liveRows(g, null)), w = M.windowsOf(g, NIGHTLY.night), s = M.sessionOf(NIGHT, w, null, NIGHTLY.night.readAt), r = M.replayAt(g, q, s, 1200);
    say(q.fresh === false && s.reads.length === 0 && r.k === -1 && r.px.every(Number.isNaN) && M.tally(s, s.end).n === w.rows.length, "nightly alone: the last session's windows replay with no price path");
  });

  return { faults, count };
}

const right = inspect(boot());
assert.deepEqual(right.faults, [], "THE MODEL passes every check of this file");
let checks = right.count;
const ok = (c, m) => { assert.ok(c, m); checks++; };

const wrong = [
  ["the net over the calls alone", [["prem = cp >= 0 && pp >= 0 ? cp + pp : NaN", "prem = cp >= 0 ? cp : NaN"]], /measures/],
  ["puts bought read as bullish", [["up: call ? split.ask : split.bid, dn: call ? split.bid : split.ask", "up: split.ask, dn: split.bid"]], /windows/],
  ["the premium lens left as a fraction", [["vrp: vrp.map((v) => v * 100)", "vrp"]], /measures/],
  ["reports not aged to the live session", [["reports[i] = cols.ed[i] - j;", "reports[i] = cols.ed[i];"]], /measures/],
  ["an absent cell read as zero", [["fill(NaN)", "fill(0)"]], /measures|threw/],
  ["the mean for the median", [["(s[(s.length - 1) >> 1] + s[s.length >> 1]) / 2", "s.reduce((a, b) => a + b, 0) / s.length"]], /median/],
  ["a lean from a simple majority", [["const LEAN = 0.65;", "const LEAN = 0.51;"]], /a lean needs/],
  ["a lean from a sliver of the premium", [["if (!(sided > 0) || sided < r.p * 0.5) return 0;", "if (!(sided > 0)) return 0;"]], /a lean needs/],
  ["one window counted twice", [["if (prev && prev.p >= prem) continue;", ""], ["const key = [r.oc || r.t + r.cp + r.k + r.exp, r.spanStart].join(\"|\")", "const key = [r.oc, r.spanStart, kept.size].join(\"|\")"]], /one window twice/],
  ["whole minutes only", [["m: F.axis(r.spanStart, day) + (Date.parse(r.spanStart) % 60000) / 60000", "m: F.axis(r.spanStart, day)"]], /own minute/],
  ["a window counted before its minute", [["if (session.rows[mid].m <= m) lo = mid + 1;", "if (session.rows[mid].m <= m + 5) lo = mid + 1;"]], /counter|flare/],
  ["the counter's lean over all the premium", [["lean: up + dn > 0 ? up / (up + dn) : null", "lean: up + dn > 0 ? up / session.all[k] : null"]], /counter/],
  ["premium drawn as radius", [["FLOW_TOP * Math.sqrt(p / top)", "FLOW_TOP * (p / top)"]], /root of the premium/],
  ["premium lights left to overlap", [["for (let pass = 0; pass < 90; pass++) {", "for (let pass = 0; pass < 0; pass++) {"]], /overlap/],
  ["a flight that stops short", [["if (t >= 1) return { ...b };", ""], ["const s = t * S,", "const s = t * S * 0.97,"]], /flight/],
  ["a flight that never pulls back", [["const rho = 1.42", "const rho = 0.05"]], /flight/],
  ["picking by centre and not by edge", [["d = Math.sqrt(dx * dx + dy * dy) - r;", "d = Math.sqrt(dx * dx + dy * dy);"]], /picking/],
  ["an arrow that goes up for down", [["ArrowUp: [0, -1], ArrowDown: [0, 1]", "ArrowUp: [0, 1], ArrowDown: [0, -1]"]], /arrow|other way/],
  ["labels allowed to touch", [["r.x < o.x + o.w + g && o.x < r.x + r.w + g", "r.x < o.x + o.w - 9 && o.x < r.x + r.w - 9"]], /labels/],
  ["a sector's name among another's lights", [["190 * (1 - own / near)", "0"], ["price = far * (small ? 1.9 : 1.1 * Math.min(1, 0.9 / view.k))", "price = far * 0.2"]], /lights around a sector's name|stands by its own names/],
  ["two labels read as one string", [["const g = (o.word && (it.soft || it.kind === \"name\")) || (o.lit && it.kind === \"name\") ? WORD_GAP : gap;", "const g = gap;"]], /labels: two on one line/],
  ["a name between its own light and a brighter one", [["|| (o.lit && it.kind === \"name\") ? WORD_GAP", "? WORD_GAP"]], /another's lit light/],
  ["a partner's name run into the figure in hand", [["const g = (o.word && (it.soft || it.kind === \"name\")) ||", "const g = (o.word && it.soft) ||"]], /two names on one line/],
  ["yesterday's windows under today's prices", [["|| (since && day < since)) return out;", ") return out;"]], /not replayed under today's/],
  ["the largest index window for all of them", [["e.p += r.p * left;", "e.p = Math.max(e.p, r.p * left);"]], /one ring at the market/],
  ["a ring that keeps what has faded", [["const left = 1 - age;", "const left = 1;"]], /one ring at the market/],
  ["labels off the edge", [["if (r.x < ex || r.y < ey || r.x + r.w > W - ex || r.y + r.h > H - ey || hits(r, it, over)) continue;", "if (hits(r, it, over)) continue;"]], /labels/],
  ["a name in the map's fading edge", [["if (r.x < ex || r.y < ey || r.x + r.w > W - ex || r.y + r.h > H - ey || hits", "if (r.x < 2 || r.y < 2 || r.x + r.w > W - 2 || r.y + r.h > H - 2 || hits"]], /labels/],
  ["a name over a control", [["(o.of === undefined || (o.of !== it.key && !over))", "(o.of !== undefined && o.of !== it.key && !over)"]], /labels/],
  ["a sector's name lost behind a light", [["|| (it.must && seat(it, true))", ""]], /nowhere else/],
  ["a name over the brightest neighbour", [["const cost = over ? hidden(r, it) +", "const cost = over ? -hidden(r, it) +"]], /covers least/],
  ["a partner's name laid on its own line", [["+ (it.tax ? it.tax(q) : 0)", ""]], /far side/],
  ["the count of names spent on those that found no place", [["(seat(it, it.over === true) || (it.must && seat(it, true))) && it.soft) soft++;", "((it.soft && ++soft), seat(it, it.over === true) || (it.must && seat(it, true)))) ;"]], /found a place/],
  ["every window sent, however small", [[".slice(0, out.cap)", ""]], /largest are held/],
  ["a record that never says it is cut", [["out.full = kept.size >= out.cap || payload.shed > 0;", "out.full = false;"]], /largest are held|whole/],
  ["yesterday's windows joined to today's", [["rows = own.filter((r) => F.etDay(r.spanStart) === at)", "rows = own"]], /sent windows/],
  ["a new session's windows added to the last", [["stored === at ? { ...lead", "stored ? { ...lead"]], /sent windows/],
  ["the lowest shown as the highest", [["const pick = (list, way) => list.sort((a, b) => (values[b] - values[a]) * way", "const pick = (list, way) => list.sort((a, b) => (values[a] - values[b]) * way"]], /standing out/],
  ["the last to report shown as the next", [["by = lens.hi > lens.lo ? 1 : -1", "by = 1"]], /standing out/],
  ["a frame around every stray", [["k = Math.floor((s.length - 1) * trim)", "k = 0"]], /leaves them air/],
  ["names out of view counted in it", [["x - r <= box.x + box.w && y - r <= box.y + box.h", "true"]], /in view/],
  ["a light's size left out of the box", [["r = radii ? radii[i] * view.k : 0", "r = 0"]], /reaches into the box/],
  ["long lines as strong as short ones", [["* (0.15 + 0.85 / (1 + (len / 150) * (len / 150)))", ""]], /fades with its length/],
  ["sector names put anywhere clear", [["return c + (near > 0 ? 190 * (1 - own / near) : 110);", "return c;"], ["price = far * (small ? 1.9 : 1.1 * Math.min(1, 0.9 / view.k))", "price = -far * 4"]], /own names/],
  ["the address forgets the minute", [["if (real(o.m)) out.push(\"m=\" + short(o.m, 0));", ""]], /address/],
  ["a filter upside down accepted", [["f && Number(f[1]) < Number(f[2])", "f"]], /address/],
  ["any text taken for a ticker", [["s: RECORD.test(s) ? s : null", "s: s || null"]], /address/],
  ["the search by size before the match", [["a.rank - b.rank || field.r[b.i] - field.r[a.i]", "field.r[b.i] - field.r[a.i]"]], /search/],
  ["a percent for a typical day", [["Math.log(1 + chg) / cols.sig[i]", "chg * 100"]], /measures/],
  ["a simple return for the log one", [["Math.log(1 + chg) / cols.sig[i]", "chg / cols.sig[i]"]], /measures/],
  ["a percentile that counts the name itself", [["if (s[mid] < v) lo = mid + 1;", "if (s[mid] <= v) lo = mid + 1;"]], /strictly below/],
  ["the reports ramp upside down", [["lo: 63, hi: 0", "lo: 0, hi: 63"]], /reports runs/],
  ["every light lit", [["return q >= from ? 0.12", "return q >= -1e9 ? 0.12"]], /is lit from/],
  ["older live rows used", [["use = fresh || same;", "use = seen;"]], /older than the nightly/],
  ["the nightly's own session taken for a newer one", [["live.day > cols.day), same", "live.day >= cols.day), same"]], /same day, not newer/],
  ["the read after the minute", [["for (const r of session.reads) if (r.m <= m) at = r;", "for (const r of session.reads) if (r.m <= m + 14) at = r;"]], /replay/],
  ["the replay from the first read", [["from = lastClose(m.now.px[i], m.now.chg[i])", "from = s ? s.base[t] : NaN"]], /over the last close/],
  ["the price scale forgotten", [["base + c[k] * (scale.px || 0)", "base + c[k]"]], /over the last close/],
  ["embers that keep the last window's lean", [["e.up += r.up; e.dn += r.dn;", "e.up = r.up; e.dn = r.dn;"]], /ember/],
  ["embers that never go out", [["heat = 1 - soft(FLARE_MIN, FLARE_MIN + EMBER_MIN, minute - r.m);", "heat = 1;"]], /ember/],
  ["index windows left out", [["r.hub ? field.n : -1", "-1"]], /ember/],
  ["a lit light no dearer than a dark one", [["(o.dear || 1) * (Math.min(", "(Math.min("]], /the dark one before the lit/],
  ["a line drawn over the market", [["if (!(a > 0) || d <= 0) return", "if (a >= 0) return"]], /behind the market/],
  ["only the near half of a line kept", [["if (t1 < 1 - 1e-9) out.push", "if (t1 < 0) out.push"]], /behind the market/],
  ["a neighbour's line lost under the market", [["Math.min(reach, Math.hypot(x0, y0), Math.hypot(x1, y1))", "reach"]], /behind the market/],
  ["a group's middle taken from its outliers", [["x0: part(spot.x, 0.25), x1: part(spot.x, 0.75)", "x0: part(spot.x, 0), x1: part(spot.x, 1)"]], /inner half/],
  ["a half day drawn as a whole one", [["close = open + length,", "close = open + 390,"]], /half day/],
];
for (const [name, patches, expect] of wrong) {
  const { faults } = inspect(boot(patches));
  ok(faults.length > 0 && faults.some((x) => expect.test(x)), "PLANTED: " + name + " is caught: " + (faults[0] || "nothing"));
}
console.log("  " + wrong.length + " planted wrong builds of the model, each caught");
console.log("\u2713 flows-field-model: " + checks + " assertions passed");
